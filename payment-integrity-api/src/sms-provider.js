const BIRD_HOSTS = Object.freeze({
  eu1: "https://eu1.platform.bird.com",
  us1: "https://us1.platform.bird.com"
});

function birdConfig(env) {
  const apiKey = env.BIRD_API_KEY;
  if (typeof apiKey !== "string" || !/^bk_(eu1|us1)_[A-Za-z0-9_-]+$/.test(apiKey)) {
    throw new Error("BIRD_API_KEY must be a regional Bird workspace key");
  }
  const region = apiKey.split("_")[1];
  return { apiKey, baseUrl: BIRD_HOSTS[region] };
}

/**
 * SMS delivery is deliberately disabled by default.
 * Set ALPINOSS_SMS_MODE=bird only after explicit operational approval.
 * Tests can inject fetchImpl and never contact Bird.
 */
export function createSmsProvider({
  env = process.env,
  fetchImpl = globalThis.fetch
} = {}) {
  const mode = env.ALPINOSS_SMS_MODE || "mock";

  if (mode === "mock") {
    return Object.freeze({
      mode,
      async sendVerificationCode({ to }) {
        if (typeof to !== "string" || !/^\+[1-9]\d{7,14}$/.test(to)) {
          throw new Error("Recipient must be a canonical E.164 phone number");
        }
        return { accepted: false, simulated: true, provider: "mock" };
      }
    });
  }

  if (mode !== "bird") {
    throw new Error("ALPINOSS_SMS_MODE must be mock or bird");
  }
  if (typeof fetchImpl !== "function") throw new Error("Fetch is unavailable");
  const { apiKey, baseUrl } = birdConfig(env);

  return Object.freeze({
    mode,
    async sendVerificationCode({ to, code }) {
      if (typeof to !== "string" || !/^\+[1-9]\d{7,14}$/.test(to)) {
        throw new Error("Recipient must be a canonical E.164 phone number");
      }
      if (typeof code !== "string" || !/^\d{6}$/.test(code)) {
        throw new Error("Verification code must contain six digits");
      }

      const response = await fetchImpl(baseUrl + "/v1/sms/messages", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + apiKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          to,
          template: {
            slug: "bird_otp_verification",
            parameters: { code }
          }
        }),
        signal: AbortSignal.timeout(10_000)
      });

      if (response.status !== 202) {
        const error = new Error("Bird did not accept the verification message");
        error.code = "SMS_PROVIDER_REJECTED";
        error.status = response.status;
        throw error;
      }
      const result = await response.json();
      if (typeof result?.id !== "string" || !result.id.startsWith("sms_")) {
        throw new Error("Bird returned an invalid message receipt");
      }
      return { accepted: true, simulated: false, provider: "bird", messageId: result.id, status: result.status || "accepted" };
    }
  });
}
