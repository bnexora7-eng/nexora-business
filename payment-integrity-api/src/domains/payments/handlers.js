import crypto from "node:crypto";

/** Mollie checkout, subscription retirement and payment webhook handlers. */
export function createPaymentHandlers(dependencies) {
  const { pool: getPool, getAuthenticatedUser, sendJson, readRequestBody, mollieRequest, publicApiUrl: PUBLIC_API_URL, paymentReturnUrl: PAYMENT_RETURN_URL } = dependencies;
  const pool = getPool();

async function handleCreatePayment(req, res) {
  if (!pool) return sendJson(res, 503, { error: "Payment service requires the database" });
  const user = await getAuthenticatedUser(req);
  if (!user) return sendJson(res, 401, { error: "Sign in to create a payment" });
  if (process.env.ENABLE_ONE_OFF_PAYMENTS !== "true") {
    return sendJson(res, 503, { error: "One-off checkout is disabled until ALPINOSS business and payment-provider readiness is confirmed", code: "one_off_payments_disabled" });
  }
  if (!process.env.MOLLIE_API_KEY) return sendJson(res, 503, { error: "Payment provider is not configured yet" });
  if (!process.env.MOLLIE_API_KEY.startsWith("test_") && !(process.env.MOLLIE_API_KEY.startsWith("live_") && process.env.ENABLE_LIVE_PAYMENTS === "true")) return sendJson(res, 503, { error: "Live payments are disabled until explicitly approved; configure a Mollie test key first" });
  const rawBody = await readRequestBody(req);
  let input;
  try { input = JSON.parse(rawBody.toString("utf8")); } catch { return sendJson(res, 400, { error: "Invalid JSON" }); }
  const quoteId = typeof input?.quote_id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.quote_id) ? input.quote_id : null;
  if (!quoteId) return sendJson(res, 422, { error: "A valid approved quote_id is required" });
  const client = await pool.connect();
  let quote;
  const orderId = crypto.randomUUID();
  try {
    await client.query("BEGIN");
    const found = await client.query("SELECT id,user_id,amount,currency,description,status,expires_at FROM project_quotes WHERE id=$1 FOR UPDATE", [quoteId]);
    if (!found.rowCount || String(found.rows[0].user_id) !== String(user.id)) {
      await client.query("ROLLBACK");
      return sendJson(res, 404, { error: "Approved quote not found" });
    }
    quote = found.rows[0];
    if (quote.status === "approved" && new Date(quote.expires_at).getTime() <= Date.now()) {
      await client.query("UPDATE project_quotes SET status='expired',updated_at=NOW() WHERE id=$1 AND status='approved'", [quoteId]);
      await client.query("COMMIT");
      return sendJson(res, 410, { error: "This quote has expired" });
    }
    if (quote.status !== "approved") {
      await client.query("ROLLBACK");
      return sendJson(res, 409, { error: "This quote is not available for payment", code: "quote_not_payable" });
    }
    await client.query(
      `INSERT INTO own_payments (order_id,user_id,quote_id,amount,currency,description,status)
       VALUES ($1,$2,$3,$4,$5,$6,'creating')`,
      [orderId,user.id,quote.id,quote.amount,quote.currency,quote.description]
    );
    await client.query("UPDATE project_quotes SET status='payment_pending',updated_at=NOW() WHERE id=$1", [quoteId]);
    await client.query("COMMIT");
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch {}
    throw error;
  } finally { client.release(); }
  const amount = Number(quote.amount).toFixed(2);
  try {
    const payment = await mollieRequest("/payments", {
      method: "POST",
      headers: { "Idempotency-Key": "alpinoss-quote-" + orderId },
      body: JSON.stringify({
        amount: { currency: quote.currency, value: amount },
        description: "ALPINOSS " + quote.description,
        redirectUrl: PAYMENT_RETURN_URL + "?payment_id=" + encodeURIComponent(orderId),
        webhookUrl: PUBLIC_API_URL + "/v1/payments/mollie-webhook",
        metadata: { order_id: orderId, user_id: String(user.id), quote_id: quote.id }
      })
    });
    const checkoutUrl = payment?._links?.checkout?.href;
    if (!payment?.id || !checkoutUrl) throw new Error("Payment provider returned an incomplete checkout response");
    await pool.query("UPDATE own_payments SET mollie_payment_id=$1,status=$2,checkout_url=$3,updated_at=NOW() WHERE order_id=$4",
      [payment.id,payment.status || "open",checkoutUrl,orderId]);
    return sendJson(res, 201, { order_id: orderId, quote_id: quote.id, payment_id: payment.id,
      status: payment.status || "open", amount: { currency: quote.currency, value: amount },
      checkout_url: checkoutUrl, mode: payment.mode || "unknown" });
  } catch (error) {
    // Keep the quote locked in payment_pending if provider outcome is uncertain.
    // This prevents a second checkout from charging the same approved quotation.
    await pool.query("UPDATE own_payments SET status='creation_unknown',updated_at=NOW() WHERE order_id=$1 AND status='creating'", [orderId]);
    throw error;
  }
}
async function handleCreateSubscriptionCheckout(req, res) {
  if (!pool) return sendJson(res, 503, { error: "Subscription service requires the database" });
  const user = await getAuthenticatedUser(req);
  if (!user) return sendJson(res, 401, { error: "Sign in to activate ALPINOSS All Access" });
  if (!process.env.MOLLIE_API_KEY) return sendJson(res, 503, { error: "Subscription payments are not configured yet" });
  if (!process.env.MOLLIE_API_KEY.startsWith("test_") && !(process.env.MOLLIE_API_KEY.startsWith("live_") && process.env.ENABLE_LIVE_PAYMENTS === "true")) {
    return sendJson(res, 503, { error: "Live payments are disabled; configure a Mollie test key first" });
  }

  // Serialize checkout creation per account. The row lock prevents parallel
  // requests from creating multiple first payments or Mollie customers.
  const client = await pool.connect();
  let orderId;
  let customerId;
  let earlyResponse = null;
  try {
    await client.query("BEGIN");
    const account = await client.query(
      "SELECT id,email,mollie_customer_id,subscription_status,subscription_access_until FROM app_users WHERE id=$1 FOR UPDATE",
      [user.id]
    );
    if (!account.rowCount) {
      await client.query("ROLLBACK");
      return sendJson(res, 401, { error: "Account no longer exists" });
    }
    const current = account.rows[0];
    if (current.subscription_status === "canceled" &&
        (!current.subscription_access_until || new Date(current.subscription_access_until).getTime() <= Date.now())) {
      await client.query(
        "UPDATE app_users SET subscription_status='inactive',mollie_subscription_id=NULL,subscription_access_until=NULL WHERE id=$1",
        [user.id]
      );
      current.subscription_status = "inactive";
      current.mollie_subscription_id = null;
      current.subscription_access_until = null;
    }
    if (current.subscription_status === "active" || current.subscription_status === "activation_pending" ||
        (current.subscription_status === "canceled" && current.subscription_access_until &&
         new Date(current.subscription_access_until).getTime() > Date.now())) {
      earlyResponse = { status: 409, body: { error: "An ALPINOSS subscription is already active or being activated" } };
    } else {
      const pendingPayment = await client.query(
        `SELECT order_id,status,checkout_url FROM own_payments
         WHERE user_id=$1 AND description='NEXORA All Access monthly subscription'
           AND status IN ('creating','creation_unknown','creation_failed','open','pending','authorized')
         ORDER BY created_at DESC LIMIT 1`,
        [user.id]
      );
      if (pendingPayment.rowCount) {
        const pending = pendingPayment.rows[0];
        earlyResponse = pending.checkout_url
          ? { status: 200, body: {
              order_id: pending.order_id, status: pending.status, checkout_url: pending.checkout_url,
              amount: { currency: "EUR", value: "29.99" }, plan: "NEXORA All Access", interval: "1 month"
            } }
          : { status: 409, body: { error: "Your subscription checkout is already being prepared. Please try again shortly." } };
      } else {
        customerId = current.mollie_customer_id;
        if (!customerId) {
          const customer = await mollieRequest("/customers", {
            method: "POST",
            body: JSON.stringify({ name: current.email, email: current.email })
          });
          if (!customer?.id || !/^cst_[A-Za-z0-9]+$/.test(customer.id)) {
            throw new Error("Mollie did not return a valid customer identifier");
          }
          customerId = customer.id;
          await client.query(
            "UPDATE app_users SET mollie_customer_id=$1,subscription_status='inactive',subscription_updated_at=NOW() WHERE id=$2",
            [customerId, user.id]
          );
        }
        orderId = crypto.randomUUID();
        await client.query(
          `INSERT INTO own_payments (order_id,user_id,amount,currency,description,status)
           VALUES ($1,$2,29.99,'EUR','NEXORA All Access monthly subscription','creating')`,
          [orderId, user.id]
        );
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
  if (earlyResponse) return sendJson(res, earlyResponse.status, earlyResponse.body);

  try {
    const payment = await mollieRequest("/payments", {
      method: "POST",
      headers: { "Idempotency-Key": "nexora-first-" + orderId },
      body: JSON.stringify({
        amount: { currency: "EUR", value: "29.99" },
        description: "NEXORA All Access - first monthly payment",
        redirectUrl: PAYMENT_RETURN_URL + "?subscription_payment=" + encodeURIComponent(orderId),
        webhookUrl: PUBLIC_API_URL + "/v1/payments/mollie-webhook",
        customerId,
        sequenceType: "first",
        metadata: { order_id: orderId, user_id: String(user.id), product: "nexora_all_access" }
      })
    });
    const checkoutUrl = payment?._links?.checkout?.href;
    if (!payment?.id || !checkoutUrl) throw new Error("Mollie returned an incomplete subscription checkout");
    await pool.query(
      "UPDATE own_payments SET mollie_payment_id=$1,status=$2,checkout_url=$3,updated_at=NOW() WHERE order_id=$4",
      [payment.id, payment.status || "open", checkoutUrl, orderId]
    );
    return sendJson(res, 201, {
      order_id: orderId, payment_id: payment.id, status: payment.status || "open",
      amount: { currency: "EUR", value: "29.99" }, checkout_url: checkoutUrl,
      plan: "NEXORA All Access", interval: "1 month", mode: payment.mode || "unknown"
    });
  } catch (error) {
    await pool.query(
      "UPDATE own_payments SET status='creation_unknown',updated_at=NOW() WHERE order_id=$1 AND status='creating'",
      [orderId]
    );
    throw error;
  }
}
async function handleGetSubscription(req,res) {
  if(!pool) return sendJson(res,503,{error:"Subscription service requires the database"});
  const user=await getAuthenticatedUser(req);
  if(!user) return sendJson(res,401,{error:"Authentication required"});
  const result=await pool.query(
    "SELECT subscription_status,subscription_started_at,subscription_updated_at,subscription_access_until FROM app_users WHERE id=$1",
    [user.id]
  );
  const row=result.rows[0];
  const accessUntil=row.subscription_access_until;
  const access=row.subscription_status==="active" ||
    (row.subscription_status==="canceled" && accessUntil && new Date(accessUntil).getTime()>Date.now());
  return sendJson(res,200,{
    plan:"NEXORA All Access",amount:{currency:"EUR",value:"29.99"},interval:"1 month",
    status:row.subscription_status,started_at:row.subscription_started_at,updated_at:row.subscription_updated_at,
    access,access_until:accessUntil,canceled_at_period_end:row.subscription_status==="canceled" && Boolean(access)
  });
}
async function handleCancelSubscription(req,res) {
  if(!pool) return sendJson(res,503,{error:"Subscription service requires the database"});
  const user=await getAuthenticatedUser(req);
  if(!user) return sendJson(res,401,{error:"Authentication required"});

  const result=await pool.query(
    "SELECT mollie_customer_id,mollie_subscription_id,subscription_status,subscription_access_until FROM app_users WHERE id=$1",
    [user.id]
  );
  const row=result.rows[0];
  if(!row) return sendJson(res,404,{error:"Account not found"});
  if(row.subscription_status==="canceled") {
    const access=Boolean(row.subscription_access_until && new Date(row.subscription_access_until).getTime()>Date.now());
    return sendJson(res,200,{status:"canceled",access,access_until:row.subscription_access_until,message:"Your ALPINOSS subscription is already canceled."});
  }
  if(!row.mollie_subscription_id || !row.mollie_customer_id) {
    return sendJson(res,409,{error:"There is no active Mollie subscription to cancel"});
  }

  const subscriptionPath="/customers/"+encodeURIComponent(row.mollie_customer_id)+"/subscriptions/"+encodeURIComponent(row.mollie_subscription_id);
  const current=await mollieRequest(subscriptionPath);
  if(current?.resource!=="subscription" || current.id!==row.mollie_subscription_id ||
     current.customerId!==row.mollie_customer_id) {
    return sendJson(res,502,{error:"Mollie subscription identity could not be verified"});
  }

  // Recover a prior request where Mollie confirmed cancellation but the local
  // database update did not complete. Mollie omits nextPaymentDate once canceled,
  // so the paid-through date must have been persisted before the DELETE call.
  if(current.status==="canceled") {
    if(!row.subscription_access_until || Number.isNaN(new Date(row.subscription_access_until).getTime())) {
      return sendJson(res,409,{error:"The subscription is canceled at Mollie but its paid-through date is missing. Manual reconciliation is required."});
    }
    await pool.query(
      "UPDATE app_users SET subscription_status='canceled',subscription_updated_at=NOW() WHERE id=$1 AND mollie_subscription_id=$2 AND subscription_status <> 'canceled'",
      [user.id,row.mollie_subscription_id]
    );
    const accessUntil=new Date(row.subscription_access_until);
    return sendJson(res,200,{
      status:"canceled",access:accessUntil.getTime()>Date.now(),access_until:accessUntil.toISOString(),
      message:"Your subscription cancellation was reconciled. Access remains available until the end of the already-paid period."
    });
  }

  if(current.status!=="active" && current.status!=="pending") {
    return sendJson(res,409,{error:"Mollie reports a subscription state that cannot be canceled safely through this request"});
  }
  if(typeof current.nextPaymentDate!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(current.nextPaymentDate)) {
    return sendJson(res,409,{error:"Mollie did not provide the next payment date. The subscription was not canceled so paid access is not lost."});
  }
  const accessUntil=new Date(current.nextPaymentDate+"T00:00:00.000Z");
  if(Number.isNaN(accessUntil.getTime())) return sendJson(res,409,{error:"Mollie returned an invalid next payment date. The subscription was not canceled."});

  // Persist the paid-through date first. If the provider cancellation succeeds
  // but our following database write fails, a retry can safely reconcile it.
  const saved=await pool.query(
    "UPDATE app_users SET subscription_access_until=$1,subscription_updated_at=NOW() WHERE id=$2 AND mollie_subscription_id=$3 AND subscription_status <> 'canceled'",
    [accessUntil.toISOString(),user.id,row.mollie_subscription_id]
  );
  if(!saved.rowCount) return sendJson(res,409,{error:"Subscription changed while cancellation was being prepared. Refresh and retry."});

  const canceled=await mollieRequest(subscriptionPath,{method:"DELETE"});
  if(canceled?.resource!=="subscription" || canceled.id!==row.mollie_subscription_id ||
     canceled.customerId!==row.mollie_customer_id || canceled.status!=="canceled") {
    throw new Error("Mollie did not confirm cancellation of the expected subscription");
  }
  const updated=await pool.query(
    "UPDATE app_users SET subscription_status='canceled',subscription_access_until=$1,subscription_updated_at=NOW() WHERE id=$2 AND mollie_subscription_id=$3",
    [accessUntil.toISOString(),user.id,row.mollie_subscription_id]
  );
  if(!updated.rowCount) throw new Error("Mollie canceled the subscription but local account reconciliation is required");

  return sendJson(res,200,{
    status:"canceled",access:accessUntil.getTime()>Date.now(),access_until:accessUntil.toISOString(),
    message:"Your subscription is canceled. Access remains available until the end of the already-paid period."
  });
}

async function handleMollieWebhook(req, res) {
  if (!pool || !process.env.MOLLIE_API_KEY) return sendJson(res, 503, { error: "Payment webhook is not configured" });
  const rawBody = await readRequestBody(req);
  const params = new URLSearchParams(rawBody.toString("utf8"));
  const molliePaymentId = params.get("id");
  if (!molliePaymentId || !/^tr_[A-Za-z0-9]+$/.test(molliePaymentId)) return sendJson(res, 400, { error: "Invalid payment identifier" });
  const payment = await mollieRequest("/payments/" + encodeURIComponent(molliePaymentId));
  if (payment?.resource !== "payment" || typeof payment.status !== "string") return sendJson(res, 400, { error: "Payment details are invalid" });
  const allowed = new Set(["open","pending","authorized","paid","canceled","expired","failed"]);
  if (!allowed.has(payment.status)) return sendJson(res, 422, { error: "Unsupported payment status" });
  const orderId = payment?.metadata?.order_id;
  if (typeof orderId === "string") {
    const existing = await pool.query(
      "SELECT order_id,user_id,quote_id,amount,currency,description,mollie_payment_id FROM own_payments WHERE order_id=$1",
      [orderId]
    );
    if (!existing.rowCount || existing.rows[0].mollie_payment_id !== molliePaymentId) return sendJson(res, 404, { error: "Payment order not found" });
    const order=existing.rows[0];
    const expectedAmount = Number(order.amount).toFixed(2);
    if (payment.amount?.currency !== order.currency || payment.amount?.value !== expectedAmount) {
      console.error("Mollie payment amount mismatch",molliePaymentId);
      return sendJson(res,409,{error:"Payment amount mismatch"});
    }
    // Mollie notifications can be delayed or delivered out of order. Once a
    // payment is paid, never let a later retry/old notification downgrade it.
    await pool.query(
      `UPDATE own_payments SET status=$1,updated_at=NOW()
       WHERE order_id=$2 AND status <> 'paid'
         AND (status NOT IN ('canceled','expired','failed') OR $1='paid')`,
      [payment.status,orderId]
    );
    if (order.quote_id) {
      const quoteStatus = payment.status === "paid" ? "paid" : payment.status === "expired" ? "expired" : ["canceled","failed"].includes(payment.status) ? "cancelled" : "payment_pending";
      await pool.query("UPDATE project_quotes SET status=$1,updated_at=NOW() WHERE id=$2 AND (status='payment_pending' OR ($1='paid' AND status IN ('cancelled','expired')))", [quoteStatus,order.quote_id]);
    }
    if (order.description === "NEXORA All Access monthly subscription" && payment.status === "paid") {
      // Serialize first-payment activation with account deletion and checkout.
      // If deletion owns the row lock first, this sees no account after it commits
      // and must not create a provider-side recurring subscription.
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const account = await client.query(
          "SELECT id,mollie_customer_id,mollie_subscription_id FROM app_users WHERE id=$1 FOR UPDATE",
          [order.user_id]
        );
        if (!account.rowCount) {
          await client.query("COMMIT");
          return sendJson(res,200,{received:true,account:"deleted"});
        }
        const member = account.rows[0];
        if (!member.mollie_customer_id) {
          throw new Error("Paid first payment has no Mollie customer reference; subscription activation requires reconciliation.");
        }
        if (!member.mollie_subscription_id) {
          await client.query(
            "UPDATE app_users SET subscription_status='activation_pending',subscription_updated_at=NOW() WHERE id=$1",
            [member.id]
          );
          const subscription = await mollieRequest(
            "/customers/" + encodeURIComponent(member.mollie_customer_id) + "/subscriptions",
            {
              method:"POST",
              headers:{"Idempotency-Key":"nexora-subscription-"+orderId},
              body:JSON.stringify({
                amount:{currency:"EUR",value:"29.99"},
                interval:"1 month",
                description:"NEXORA All Access",
                webhookUrl:PUBLIC_API_URL+"/v1/payments/mollie-webhook",
                metadata:{user_id:String(member.id),product:"nexora_all_access"}
              })
            }
          );
          if (!subscription?.id) throw new Error("Mollie did not confirm the recurring subscription");
          const mollieStatus = subscription.status === "active" ? "active" : "activation_pending";
          await client.query(
            "UPDATE app_users SET mollie_subscription_id=$1,subscription_status=$2,subscription_access_until=NULL,subscription_started_at=CASE WHEN $2='active' THEN COALESCE(subscription_started_at,NOW()) ELSE subscription_started_at END,subscription_updated_at=NOW() WHERE id=$3",
            [subscription.id,mollieStatus,member.id]
          );
        } else {
          // Mollie may retry the first-payment webhook. Never treat a duplicate
          // notification as proof that the recurring subscription itself is active.
          const subscription = await mollieRequest(
            "/customers/" + encodeURIComponent(member.mollie_customer_id) +
            "/subscriptions/" + encodeURIComponent(member.mollie_subscription_id)
          );
          const confirmedStatus = subscription.status === "active"
            ? "active"
            : subscription.status === "canceled"
              ? "canceled"
              : "activation_pending";
          await client.query(
            "UPDATE app_users SET subscription_status=$1,subscription_started_at=CASE WHEN $1='active' THEN COALESCE(subscription_started_at,NOW()) ELSE subscription_started_at END,subscription_updated_at=NOW() WHERE id=$2",
            [confirmedStatus,member.id]
          );
        }
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }
    return sendJson(res,200,{received:true});
  }
  const subscriptionId=payment.subscriptionId || payment.subscription_id;
  if (typeof subscriptionId === "string") {
    // Mollie Payment resources include createdAt. Reject an incomplete event
    // rather than applying an ordering decision based on webhook arrival time.
    const paymentCreatedAt = typeof payment.createdAt === "string" ? new Date(payment.createdAt) : null;
    if (!paymentCreatedAt || Number.isNaN(paymentCreatedAt.getTime())) {
      return sendJson(res,422,{error:"Recurring payment is missing a valid creation timestamp"});
    }
    // A paid renewal only grants membership when Mollie confirms the exact
    // NEXORA All Access amount and currency configured for this product.
    if (payment.amount?.currency !== "EUR" || payment.amount?.value !== "29.99") {
      console.error("Mollie recurring payment amount mismatch",molliePaymentId);
      return sendJson(res,409,{error:"Recurring payment amount mismatch"});
    }
    const client=await pool.connect();
    try {
      await client.query("BEGIN");
      const member=await client.query(
        "SELECT id,mollie_customer_id,subscription_status,subscription_last_payment_created_at FROM app_users WHERE mollie_subscription_id=$1 FOR UPDATE",
        [subscriptionId]
      );
      if(!member.rowCount) {
        await client.query("ROLLBACK");
        return sendJson(res,404,{error:"Recurring subscription not found"});
      }
      const current=member.rows[0];
      let nextStatus = payment.status === "paid" ? "active" : null;

      if (current.subscription_status === "canceled") {
        await client.query("COMMIT");
        return sendJson(res,200,{received:true,subscription:true});
      }

      if (["failed", "canceled", "expired"].includes(payment.status)) {
        // Mollie may retry failed subscription payments. A failed payment
        // attempt alone does not end the recurring subscription or its access.
        // Revoke access only after Mollie confirms a terminal subscription state.
        if (!current.mollie_customer_id) {
          await client.query("ROLLBACK");
          return sendJson(res,502,{error:"Mollie customer reference is missing"});
        }
        const providerSubscription = await mollieRequest(
          "/customers/" + encodeURIComponent(current.mollie_customer_id) +
          "/subscriptions/" + encodeURIComponent(subscriptionId)
        );
        if (providerSubscription?.resource !== "subscription" ||
            providerSubscription.id !== subscriptionId ||
            !["pending","active","canceled","suspended","completed"].includes(providerSubscription.status)) {
          await client.query("ROLLBACK");
          return sendJson(res,502,{error:"Mollie subscription status could not be verified"});
        }
        if (["canceled","suspended","completed"].includes(providerSubscription.status)) {
          nextStatus = "past_due";
        }
      }

      const lastApplied=current.subscription_last_payment_created_at
        ? new Date(current.subscription_last_payment_created_at).getTime()
        : 0;
      if(nextStatus && paymentCreatedAt.getTime()>lastApplied) {
        await client.query(
          `UPDATE app_users
           SET subscription_status=$1,subscription_last_payment_created_at=$2,subscription_updated_at=NOW()
           WHERE id=$3 AND subscription_status <> 'canceled'`,
          [nextStatus,paymentCreatedAt.toISOString(),current.id]
        );
      }
      await client.query("COMMIT");
    } catch(error) {
      await client.query("ROLLBACK").catch(()=>{});
      throw error;
    } finally {
      client.release();
    }
    return sendJson(res,200,{received:true,subscription:true});
  }
  return sendJson(res,400,{error:"Payment is not linked to a known ALPINOSS order or subscription"});
}
async function handleGetPayment(req, res, orderId) {
  if (!pool) return sendJson(res, 503, { error: "Payment service requires the database" });
  const user = await getAuthenticatedUser(req);
  if (!user) return sendJson(res, 401, { error: "Authentication required" });
  const result = await pool.query(
    `SELECT order_id,amount,currency,description,status,created_at,updated_at
     FROM own_payments WHERE order_id=$1 AND user_id=$2`,
    [orderId,user.id]
  );
  if (!result.rowCount) return sendJson(res, 404, { error: "Payment not found" });
  const p = result.rows[0];
  return sendJson(res, 200, {
    order_id: p.order_id, amount: { currency: p.currency, value: Number(p.amount).toFixed(2) },
    description: p.description, status: p.status, created_at: p.created_at, updated_at: p.updated_at,
    paid: p.status === "paid"
  });
}

const {
  handleRegister, handleLogin, handleVerifyEmail, handleResendVerification,
  handleRequestPasswordReset, handleResetPassword, handleMe, handleLogout
} = createAuthHandlers({
  pool: () => pool,
  authRateLimited,
  createUserSession,
  getBearerToken,
  hashPassword,
  verifyPassword,
  hashSessionToken,
  createActionToken,
  hashActionToken,
  sendVerificationEmail,
  sendPasswordResetEmail,
  readRequestBody,
  sendJson
});


  return { handleCreatePayment, handleCreateSubscriptionCheckout, handleGetSubscription, handleCancelSubscription, handleMollieWebhook, handleGetPayment };
}
