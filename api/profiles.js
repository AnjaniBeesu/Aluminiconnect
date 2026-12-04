import pg from "pg";
import { createRemoteJWKSet, jwtVerify } from "jose";

const { Pool } = pg;
let pool;
function getPool() {
  if (!pool) pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000, ssl: { rejectUnauthorized: false } });
  return pool;
}
const jwks = createRemoteJWKSet(new URL(process.env.NEON_AUTH_JWKS_URL));
async function getUser(req) {
  const header = req.headers.authorization || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  try {
    const { payload } = await jwtVerify(match[1], jwks, { issuer: new URL(process.env.NEON_AUTH_BASE_URL).origin });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch { return null; }
}
function send(res, status, body) {
  res.status(status).setHeader("Cache-Control","no-store").json(body);
}
export default async function handler(req,res) {
  res.setHeader("X-Content-Type-Options","nosniff");
  if (req.method === "OPTIONS") return res.status(204).end();
  try {
    if (req.method === "GET" && req.query?.me === "1") {
      const userId = await getUser(req);
      if (!userId) return send(res,401,{error:"Please sign in to view your profile."});
      const result = await getPool().query("SELECT full_name, college, joining_year, graduating_year, branch, linkedin_url, is_public FROM alumni_profiles WHERE user_id = $1",[userId]);
      return send(res,200,{profile:result.rows[0] || null});
    }
    if (req.method === "GET") {
      const result = await getPool().query(
        "SELECT full_name, college, joining_year, graduating_year, branch, linkedin_url FROM alumni_profiles WHERE is_public = TRUE ORDER BY full_name ASC LIMIT 500"
      );
      return send(res,200,{profiles:result.rows});
    }
    if (req.method === "POST") {
      const userId = await getUser(req);
      if (!userId) return send(res,401,{error:"Your session expired. Please sign in again."});
      const body = req.body || {};
      const fullName = String(body.name || "").trim();
      const college = String(body.college || "").trim();
      const branch = String(body.branch || "").trim();
      const linkedin = String(body.linkedin || "").trim();
      const joiningYear = Number(body.joiningYear);
      const graduatingYear = Number(body.graduatingYear);
      const isPublic = body.isPublic === true;
      if (!fullName || fullName.length > 100 || !college || college.length > 180 || !branch || branch.length > 120 ||
          !Number.isInteger(joiningYear) || !Number.isInteger(graduatingYear) || joiningYear < 1950 ||
          graduatingYear > 2040 || graduatingYear < joiningYear ||
          !/^https?:\/\/(www\.)?linkedin\.com\/in\/[^/]+\/?$/i.test(linkedin)) {
        return send(res,400,{error:"Check the profile fields and LinkedIn URL, then try again."});
      }
      const result = await getPool().query(
        `INSERT INTO alumni_profiles (user_id,full_name,college,joining_year,graduating_year,branch,linkedin_url,is_public,updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
         ON CONFLICT (user_id) DO UPDATE SET full_name=EXCLUDED.full_name,college=EXCLUDED.college,
         joining_year=EXCLUDED.joining_year,graduating_year=EXCLUDED.graduating_year,branch=EXCLUDED.branch,
         linkedin_url=EXCLUDED.linkedin_url,is_public=EXCLUDED.is_public,updated_at=NOW()
         RETURNING full_name,college,joining_year,graduating_year,branch,linkedin_url,is_public`,
        [userId,fullName,college,joiningYear,graduatingYear,branch,linkedin,isPublic]
      );
      return send(res,200,{profile:result.rows[0]});
    }
    res.setHeader("Allow","GET, POST, OPTIONS");
    return send(res,405,{error:"Method not allowed."});
  } catch (error) {
    console.error("AlumniConnect API error:",error);
    return send(res,500,{error:"The service is temporarily unavailable. Please try again."});
  }
}
