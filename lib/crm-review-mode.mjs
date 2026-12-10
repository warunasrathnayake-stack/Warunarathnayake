// Review settings never apply to production, another branch or a custom domain.
export const reviewBranch = "feature/whatsapp-crm-review";
export const reviewEmail = "crm-preview@waruna.example";
export const reviewUser = "4bbc5536-5fc2-4443-8acb-ba3d59dfd06d";

export function reviewMode(env = process.env) {
  return env.VERCEL_ENV === "preview" && env.VERCEL_GIT_COMMIT_REF === reviewBranch
    && env.WARUNA_CRM_REVIEW_MODE === "true";
}
