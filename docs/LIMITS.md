# Free-tier limits

Phase 0 task: open each pricing page, copy the real current limits into this table, and fill in
the date. Everything marked "to verify" comes from memory and may be out of date. If a service
turns out not to fit, change the plan before building on it.

| Service            | What we use it for                | Limits that matter                                                                                                                                   | Verified on |
| ------------------ | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| GitHub Actions     | CI                                | Free for public repos (to verify)                                                                                                                    |             |
| Vercel Hobby       | Web hosting                       | Non-commercial use only (to verify)                                                                                                                  |             |
| Render free        | API hosting                       | Sleeps when idle, monthly hours (to verify)                                                                                                          |             |
| Neon free          | Postgres                          | Storage cap, scales to zero (to verify)                                                                                                              |             |
| Brevo free         | Email                             | Daily send cap, verified sender (to verify)                                                                                                          |             |
| Razorpay test mode | Payments                          | Test mode only, no real money (to verify)                                                                                                            |             |
| Agora              | Video calls                       | Free recurring 10,000 standard RTC min/month (no credit card; 720p HD counts at ~4× ≈ 2,500 HD min/mo — verify current pricing before relying on it) |             |
| Sentry free        | Error tracking                    | Monthly event cap (to verify)                                                                                                                        |             |
| UptimeRobot free   | Keep the API awake, uptime checks | Check interval (to verify)                                                                                                                           |             |

## Things to confirm

- [x] Vercel's terms allow a free portfolio project like this one. If not, use Netlify.
- [x] Neon supports `CREATE EXTENSION btree_gist;` (needed for the double-booking constraint).
- [x] Brevo can send from a single verified address without owning a domain.
- [x] Razorpay test mode is available without business verification.
