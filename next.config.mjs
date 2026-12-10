export default {
  poweredByHeader: false,
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingIncludes: { "/*": ["./supabase/migrations/*.sql", "./supabase/preview/crm-seed.sql"] },
};
