/** Account registration, verification, login and session endpoint handlers. */
export function createAuthHandlers(dependencies) {
  const {
    pool: getPool, authRateLimited, createUserSession, getBearerToken,
    hashPassword, verifyPassword, hashSessionToken, createActionToken,
    hashActionToken, sendVerificationEmail, sendPasswordResetEmail,
    readRequestBody, sendJson
  } = dependencies;
  const pool = getPool();

async function issueEmailActionToken(userId,purpose,lifetime) {
  const token=createActionToken();
  await pool.query("UPDATE email_action_tokens SET consumed_at=NOW() WHERE user_id=$1 AND purpose=$2 AND consumed_at IS NULL",[userId,purpose]);
  await pool.query("INSERT INTO email_action_tokens (user_id,token_hash,purpose,expires_at) VALUES ($1,$2,$3,NOW()+($4 * INTERVAL '1 second'))",[userId,hashActionToken(token),purpose,lifetime]);
  return token;
}
async function consumeEmailActionToken(token,purpose) {
  if(typeof token!=="string"||token.length<30||token.length>200) return null;
  const result=await pool.query("UPDATE email_action_tokens SET consumed_at=NOW() WHERE token_hash=$1 AND purpose=$2 AND consumed_at IS NULL AND expires_at>NOW() RETURNING user_id",[hashActionToken(token),purpose]);
  return result.rows[0]?.user_id||null;
}

async function handleRegister(req,res) {
  if(!pool) return sendJson(res,503,{error:"Account service is not configured; database is required"});
  if(await authRateLimited(req)) return sendJson(res,429,{error:"Too many account attempts; try again in 15 minutes"});
  const raw=await readRequestBody(req); let input;
  try { input=JSON.parse(raw.toString("utf8")); } catch { return sendJson(res,400,{error:"Invalid JSON"}); }
  const email=typeof input?.email==="string"?input.email.trim().toLowerCase():"";
  const password=typeof input?.password==="string"?input.password:"";
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254) return sendJson(res,422,{error:"Enter a valid email address"});
  if(password.length<12||password.length>128) return sendJson(res,422,{error:"Password must contain 12 to 128 characters"});
  try {
    const passwordHash=await hashPassword(password);
    const created=await pool.query("INSERT INTO app_users (email,password_hash) VALUES ($1,$2) RETURNING id,email,created_at",[email,passwordHash]);
    const user=created.rows[0];
    const token=await issueEmailActionToken(user.id,"verify_email",86400);
    try { await sendVerificationEmail(user.email,token); }
    catch(error) {
      console.error("Verification email delivery failed:",error.message);
      return sendJson(res,503,{error:"Account created but verification email could not be sent. Configure the transactional email provider, then request a new verification email."});
    }
    return sendJson(res,201,{status:"verification_required",message:"Check your inbox and confirm your email address before signing in.",email:user.email});
  } catch(error) {
    if(error.code==="23505") return sendJson(res,409,{error:"An account with this email already exists. Try signing in or requesting a verification email."});
    throw error;
  }
}

async function handleLogin(req,res) {
  if(!pool) return sendJson(res,503,{error:"Account service is not configured; database is required"});
  if(await authRateLimited(req)) return sendJson(res,429,{error:"Too many account attempts; try again in 15 minutes"});
  const raw=await readRequestBody(req); let input;
  try { input=JSON.parse(raw.toString("utf8")); } catch { return sendJson(res,400,{error:"Invalid JSON"}); }
  const email=typeof input?.email==="string"?input.email.trim().toLowerCase():"";
  const password=typeof input?.password==="string"?input.password:"";
  if(!email||email.length>254||!password||password.length>128) return sendJson(res,401,{error:"Email or password is incorrect"});
  const found=await pool.query("SELECT id,email,password_hash,created_at,email_verified_at FROM app_users WHERE email=$1",[email]);
  if(!found.rowCount||!(await verifyPassword(password,found.rows[0].password_hash))) return sendJson(res,401,{error:"Email or password is incorrect"});
  const user=found.rows[0];
  if(!user.email_verified_at) return sendJson(res,403,{error:"Confirm your email address before signing in. You can request a new verification email.",code:"email_not_verified"});
  const token=await createUserSession(user.id);
  return sendJson(res,200,{token,token_type:"Bearer",expires_in:2592000,user:{id:String(user.id),email:user.email,created_at:user.created_at}});
}

async function handleVerifyEmail(req,res) {
  if(!pool) return sendJson(res,503,{error:"Account service is not configured"});
  const raw=await readRequestBody(req); let input;
  try { input=JSON.parse(raw.toString("utf8")); } catch { return sendJson(res,400,{error:"Invalid JSON"}); }
  const token=input?.token;
  if(typeof token!=="string"||token.length<30||token.length>200) return sendJson(res,400,{error:"This verification link is invalid, expired or already used. Request a new link."});
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const consumed=await client.query("UPDATE email_action_tokens SET consumed_at=NOW() WHERE token_hash=$1 AND purpose='verify_email' AND consumed_at IS NULL AND expires_at>NOW() RETURNING user_id",[hashActionToken(token)]);
    if(!consumed.rowCount) { await client.query("ROLLBACK"); return sendJson(res,400,{error:"This verification link is invalid, expired or already used. Request a new link."}); }
    await client.query("UPDATE app_users SET email_verified_at=COALESCE(email_verified_at,NOW()),updated_at=NOW() WHERE id=$1",[consumed.rows[0].user_id]);
    await client.query("COMMIT");
    return sendJson(res,200,{status:"email_verified",message:"Email address confirmed. You can now sign in."});
  } catch(error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
async function handleResendVerification(req,res) {
  if(!pool) return sendJson(res,503,{error:"Account service is not configured"});
  if(await authRateLimited(req)) return sendJson(res,429,{error:"Too many account attempts; try again in 15 minutes"});
  const raw=await readRequestBody(req); let input;
  try { input=JSON.parse(raw.toString("utf8")); } catch { return sendJson(res,400,{error:"Invalid JSON"}); }
  const email=typeof input?.email==="string"?input.email.trim().toLowerCase():"";
  if(email&&email.length<=254) {
    const found=await pool.query("SELECT id,email,email_verified_at FROM app_users WHERE email=$1",[email]);
    if(found.rowCount&&!found.rows[0].email_verified_at) {
      const token=await issueEmailActionToken(found.rows[0].id,"verify_email",86400);
      try {
        await sendVerificationEmail(email,token);
      } catch(error) {
        // Keep the response identical for known and unknown addresses.
        console.error("Verification email resend failed:",error.message);
      }
    }
  }
  return sendJson(res,200,{status:"if_pending_sent",message:"If this address has an account awaiting verification, a new link has been sent."});
}

async function handleRequestPasswordReset(req,res) {
  if(!pool) return sendJson(res,503,{error:"Account service is not configured"});
  if(await authRateLimited(req)) return sendJson(res,429,{error:"Too many account attempts; try again in 15 minutes"});
  const raw=await readRequestBody(req); let input;
  try { input=JSON.parse(raw.toString("utf8")); } catch { return sendJson(res,400,{error:"Invalid JSON"}); }
  const email=typeof input?.email==="string"?input.email.trim().toLowerCase():"";
  if(email&&email.length<=254) {
    const found=await pool.query("SELECT id,email,email_verified_at FROM app_users WHERE email=$1",[email]);
    if(found.rowCount&&found.rows[0].email_verified_at) {
      const token=await issueEmailActionToken(found.rows[0].id,"reset_password",3600);
      try {
        await sendPasswordResetEmail(email,token);
      } catch(error) {
        // Do not reveal whether an account exists when SMTP delivery fails.
        console.error("Password reset email delivery failed:",error.message);
      }
    }
  }
  return sendJson(res,200,{status:"if_account_sent",message:"If a verified account exists for this address, password reset instructions have been sent."});
}

async function handleResetPassword(req,res) {
  if(!pool) return sendJson(res,503,{error:"Account service is not configured"});
  if(await authRateLimited(req)) return sendJson(res,429,{error:"Too many account attempts; try again in 15 minutes"});
  const raw=await readRequestBody(req); let input;
  try { input=JSON.parse(raw.toString("utf8")); } catch { return sendJson(res,400,{error:"Invalid JSON"}); }
  const password=typeof input?.password==="string"?input.password:"";
  const token=input?.token;
  if(password.length<12||password.length>128) return sendJson(res,422,{error:"Password must contain 12 to 128 characters"});
  if(typeof token!=="string"||token.length<30||token.length>200) return sendJson(res,400,{error:"This reset link is invalid, expired or already used. Request a new one."});
  const passwordHash=await hashPassword(password);
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const consumed=await client.query("UPDATE email_action_tokens SET consumed_at=NOW() WHERE token_hash=$1 AND purpose='reset_password' AND consumed_at IS NULL AND expires_at>NOW() RETURNING user_id",[hashActionToken(token)]);
    if(!consumed.rowCount) { await client.query("ROLLBACK"); return sendJson(res,400,{error:"This reset link is invalid, expired or already used. Request a new one."}); }
    const userId=consumed.rows[0].user_id;
    await client.query("UPDATE app_users SET password_hash=$1,updated_at=NOW() WHERE id=$2",[passwordHash,userId]);
    await client.query("UPDATE app_sessions SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL",[userId]);
    await client.query("UPDATE email_action_tokens SET consumed_at=NOW() WHERE user_id=$1 AND purpose='reset_password' AND consumed_at IS NULL",[userId]);
    await client.query("COMMIT");
    return sendJson(res,200,{status:"password_reset",message:"Password changed. Sign in using your new password."});
  } catch(error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

async function handleMe(req, res) {
  if (!pool) return sendJson(res, 503, { error: "Account service is not configured; database is required" });
  const token = getBearerToken(req);
  if (!token) return sendJson(res, 401, { error: "Authentication required" });
  const result = await pool.query(
    `SELECT u.id, u.email, u.created_at, u.subscription_status
     FROM app_sessions s JOIN app_users u ON u.id=s.user_id
     WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at > NOW()
       AND u.email_verified_at IS NOT NULL`,
    [hashSessionToken(token)]
  );
  if (!result.rowCount) return sendJson(res, 401, { error: "Session is invalid or expired" });
  const user = result.rows[0];
  return sendJson(res, 200, { user: { id: String(user.id), email: user.email, created_at: user.created_at, subscription_status: user.subscription_status } });
}
async function handleLogout(req, res) {
  if (!pool) return sendJson(res, 503, { error: "Account service is not configured; database is required" });
  const token = getBearerToken(req);
  if (!token) return sendJson(res, 401, { error: "Authentication required" });
  await pool.query("UPDATE app_sessions SET revoked_at=NOW() WHERE token_hash=$1 AND revoked_at IS NULL", [hashSessionToken(token)]);
  return sendJson(res, 200, { status: "signed_out" });
}


  return { handleRegister, handleLogin, handleVerifyEmail, handleResendVerification, handleRequestPasswordReset, handleResetPassword, handleMe, handleLogout };
}
