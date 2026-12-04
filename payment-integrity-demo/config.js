// Use the same-origin Netlify function for Netlify deploy previews and the main site.
// GitHub Pages continues to use the Render API until its deployment is independently confirmed.
const netlifyHost = window.location.hostname;
const useNetlifyDemo = netlifyHost === "nexora-business-2026.netlify.app" ||
  /^deploy-preview-\\d+--nexora-business-2026\\.netlify\\.app$/.test(netlifyHost);
window.ALPINOSS_API_BASE_URL = useNetlifyDemo
  ? window.location.origin
  : "https://nexora-payment-integrity-api.onrender.com";
window.ALPINOSS_DEMO_API_MODE = useNetlifyDemo ? "netlify" : "render";
