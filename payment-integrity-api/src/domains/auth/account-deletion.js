/** Safe account deletion, including provider-side payment reconciliation. */
export function createAccountDeletionHandlers(dependencies) {
  const { pool: getPool, mollieRequest, getAuthenticatedUser, authRateLimited, verifyPassword, readRequestBody, sendJson } = dependencies;
  const pool = getPool();

function accountDeletionConflict(message) {
  const error = new Error(message);
  error.statusCode = 409;
  return error;
}

async function deleteUserAccount(userId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Lock the account before checking billing state. Checkout creation uses
    // the same row lock, so deletion cannot race a new first payment.
    const billing = await client.query(
      "SELECT mollie_customer_id,mollie_subscription_id,subscription_status FROM app_users WHERE id=$1 FOR UPDATE",
      [userId]
    );
    const account = billing.rows[0];
    if (!account) {
      await client.query("COMMIT");
      return;
    }

    const pendingPayments = await client.query(
      `SELECT order_id,mollie_payment_id,status FROM own_payments
       WHERE user_id=$1
         AND status IN ('creating','creation_unknown','creation_failed','open','pending','authorized')
       ORDER BY created_at DESC`,
      [userId]
    );
    for (const pending of pendingPayments.rows) {
      if (!pending.mollie_payment_id) {
        throw accountDeletionConflict("An ALPINOSS subscription payment is still being created or its provider result is uncertain. Account deletion is paused until payment reconciliation completes.");
      }
      if (!process.env.MOLLIE_API_KEY) {
        throw accountDeletionConflict("A pending Mollie payment must be verified and canceled before deleting this account.");
      }
      const paymentPath = "/payments/" + encodeURIComponent(pending.mollie_payment_id);
      const providerPayment = await mollieRequest(paymentPath);
      if (providerPayment?.resource !== "payment" || providerPayment.id !== pending.mollie_payment_id) {
        throw accountDeletionConflict("Mollie payment identity could not be verified. Account deletion is paused for reconciliation.");
      }
      if (["paid", "canceled", "expired", "failed"].includes(providerPayment.status)) {
        await client.query(
          "UPDATE own_payments SET status=$1,updated_at=NOW() WHERE order_id=$2",
          [providerPayment.status, pending.order_id]
        );
        continue;
      }
      if (providerPayment.isCancelable !== true) {
        throw accountDeletionConflict("Mollie reports that the pending first payment cannot be canceled safely. Account deletion is paused for reconciliation.");
      }
      const canceledPayment = await mollieRequest(paymentPath, { method: "DELETE" });
      if (canceledPayment?.resource !== "payment" || canceledPayment.id !== pending.mollie_payment_id ||
          canceledPayment.status !== "canceled") {
        throw accountDeletionConflict("Mollie did not confirm cancellation of the pending first payment. Account deletion is paused.");
      }
      await client.query(
        "UPDATE own_payments SET status='canceled',updated_at=NOW() WHERE order_id=$1",
        [pending.order_id]
      );
    }

    const paidFirstPayment = await client.query(
      `SELECT order_id FROM own_payments
       WHERE user_id=$1 AND description='NEXORA All Access monthly subscription' AND status='paid'
       ORDER BY created_at DESC LIMIT 1`,
      [userId]
    );
    if (paidFirstPayment.rowCount && !account.mollie_subscription_id) {
      throw accountDeletionConflict("A first subscription payment has been received but recurring subscription activation is not yet reconciled. Account deletion is paused.");
    }

    const subscriptionMayBeActive = ["active", "activation_pending", "past_due"].includes(account.subscription_status);
    if (subscriptionMayBeActive && !account.mollie_subscription_id) {
      throw accountDeletionConflict("The recurring subscription status cannot be safely verified yet. Retry account deletion after subscription reconciliation.");
    }
    if (account.mollie_subscription_id) {
      if (!account.mollie_customer_id) {
        throw accountDeletionConflict("The recurring subscription is missing its Mollie customer reference. Account deletion is paused for reconciliation.");
      }
      if (!process.env.MOLLIE_API_KEY) {
        throw accountDeletionConflict("The recurring Mollie subscription must be verified and canceled before deleting this account.");
      }
      const subscriptionPath = "/customers/" + encodeURIComponent(account.mollie_customer_id) +
        "/subscriptions/" + encodeURIComponent(account.mollie_subscription_id);
      const current = await mollieRequest(subscriptionPath);
      if (current?.resource !== "subscription" || current.id !== account.mollie_subscription_id ||
          current.customerId !== account.mollie_customer_id ||
          !["pending", "active", "canceled", "suspended", "completed"].includes(current.status)) {
        throw accountDeletionConflict("Mollie subscription identity or state could not be verified. Account deletion is paused for reconciliation.");
      }
      if (["active", "pending"].includes(current.status)) {
        const canceled = await mollieRequest(subscriptionPath, { method: "DELETE" });
        if (canceled?.resource !== "subscription" || canceled.id !== account.mollie_subscription_id ||
            canceled.customerId !== account.mollie_customer_id || canceled.status !== "canceled") {
          throw accountDeletionConflict("Mollie did not confirm recurring subscription cancellation. Account deletion is paused.");
        }
      }
    }

    // Keep only legally required payment ledger fields; permanently detach them from the deleted account.
    await client.query("UPDATE own_payments SET user_id=NULL WHERE user_id=$1", [userId]);
    await client.query("DELETE FROM app_users WHERE id=$1", [userId]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function handleDeleteAccount(req, res) {
  if (!pool) return sendJson(res, 503, { error: "Account service is not configured; database is required" });
  const user = await getAuthenticatedUser(req);
  if (!user) return sendJson(res, 401, { error: "Authentication required" });
  await deleteUserAccount(user.id);
  return sendJson(res, 200, { status: "account_deleted", retained: "Unlinked payment records may be retained where legally required." });
}

async function handleWebAccountDeletion(req, res) {
  if (!pool) return sendJson(res, 503, { error: "Account service is not configured; database is required" });
  if (await authRateLimited(req)) return sendJson(res, 429, { error: "Too many account attempts; try again in 15 minutes" });
  const rawBody = await readRequestBody(req);
  let input;
  try { input = JSON.parse(rawBody.toString("utf8")); } catch { return sendJson(res, 400, { error: "Invalid JSON" }); }
  const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input?.password === "string" ? input.password : "";
  if (!email || email.length > 254 || !password || password.length > 128) return sendJson(res, 401, { error: "Email or password is incorrect" });
  const found = await pool.query("SELECT id,password_hash FROM app_users WHERE email=$1", [email]);
  if (!found.rowCount || !(await verifyPassword(password, found.rows[0].password_hash))) {
    return sendJson(res, 401, { error: "Email or password is incorrect" });
  }
  await deleteUserAccount(found.rows[0].id);
  return sendJson(res, 200, { status: "account_deleted", retained: "Unlinked payment records may be retained where legally required." });
}



  return { handleDeleteAccount, handleWebAccountDeletion };
}
