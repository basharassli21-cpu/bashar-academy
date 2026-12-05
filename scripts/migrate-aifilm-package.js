// Allows sale_records.package_name = 'aifilm' (AI filmmaking course). Idempotent.
// Run: node scripts/migrate-aifilm-package.js
require('dotenv').config({ path: '.env.local' })
const { neon } = require('@neondatabase/serverless')
const sql = neon(process.env.DATABASE_URL || process.env.POSTGRES_URL)
sql.transaction([
  sql`ALTER TABLE sale_records DROP CONSTRAINT IF EXISTS sale_records_package_name_check`,
  sql`ALTER TABLE sale_records ADD CONSTRAINT sale_records_package_name_check CHECK (package_name IN ('elite','professional','starter','aifilm'))`,
]).then(() => console.log('✅ sale_records accepts aifilm'))
  .catch(err => { console.error('❌', err.message); process.exit(1) })
