import test from "node:test";
import assert from "node:assert/strict";
import { createSmsProvider } from "../src/sms-provider.js";

test("SMS provider defaults to mock and never sends a network request", async () => {
  let called = false;
  const provider = createSmsProvider({
    env: {},
    fetchImpl: async () => { called = true; throw new Error("network must not be used"); }
  });
  assert.equal(provider.mode, "mock");
  assert.deepEqual(await provider.sendVerificationCode({ to: "+31612345678", code: "123456" }), {
    accepted: false, simulated: true, provider: "mock"
  });
  assert.equal(called, false);
});

test("mock provider validates E.164 recipient", async () => {
  const provider = createSmsProvider({ env: {} });
  await assert.rejects(provider.sendVerificationCode({ to: "0612345678", code: "123456" }));
});

test("Bird adapter uses EU regional host and built-in OTP template", async () => {
  let request;
  const provider = createSmsProvider({
    env: { ALPINOSS_SMS_MODE: "bird", BIRD_API_KEY: "bk_eu1_test_key" },
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { status: 202, json: async () => ({ id: "sms_test123", status: "accepted" }) };
    }
  });
  const result = await provider.sendVerificationCode({ to: "+31612345678", code: "004201" });
  assert.equal(request.url, "https://eu1.platform.bird.com/v1/sms/messages");
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.headers.Authorization, "Bearer bk_eu1_test_key");
  assert.deepEqual(JSON.parse(request.options.body), {
    to: "+31612345678",
    template: { slug: "bird_otp_verification", parameters: { code: "004201" } }
  });
  assert.equal(result.accepted, true);
  assert.equal(result.messageId, "sms_test123");
});

test("Bird adapter rejects non-202 responses", async () => {
  const provider = createSmsProvider({
    env: { ALPINOSS_SMS_MODE: "bird", BIRD_API_KEY: "bk_eu1_test_key" },
    fetchImpl: async () => ({ status: 401, json: async () => ({}) })
  });
  await assert.rejects(
    provider.sendVerificationCode({ to: "+31612345678", code: "123456" }),
    error => error.code === "SMS_PROVIDER_REJECTED" && error.status === 401
  );
});

test("Bird mode requires a valid regional API key and code", async () => {
  assert.throws(() => createSmsProvider({ env: { ALPINOSS_SMS_MODE: "bird" } }));
  const provider = createSmsProvider({
    env: { ALPINOSS_SMS_MODE: "bird", BIRD_API_KEY: "bk_eu1_test_key" },
    fetchImpl: async () => ({ status: 202, json: async () => ({ id: "sms_test123" }) })
  });
  await assert.rejects(provider.sendVerificationCode({ to: "+31612345678", code: "bad" }));
});
