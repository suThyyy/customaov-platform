# Room Modes production release register — VERIFIED_APPLIED

Project: mbgiwrocfacxianindfp. PO release confirmation: 2026-12-01. Execution order: **01 → 02 → 03 → 04 → 05 → 06 → 07 → 09 → 08**.
External-to-database tracking; native Supabase ledger still absent, verified read-only. PO reports manual SQL Editor execution and all postflight PASS; exact operator identity, execution timestamps and original postflight output were not supplied and are not invented. Evidence verification timestamp04:27:58 UTC: all gates true;04:30:09 UTC: normalized live09 function/guard and07 capability body hashes match local source. This is not a reconstruction of SQL Editor execution logs or proof of every originally executed SQL byte.

| Order | Migration | SHA-256 | Status | Operator / approval / UTC start-end / outcome / postflight |
| --- | --- | --- | --- | --- |
| 01 | game_roster_foundation | 9020AA2A8FE1BB0ABF96BA7E3261EBEB74E080A165402AF92D5FAF6DE2EFFDB3 | VERIFIED_APPLIED | PO execution/postflight confirmation |
| 02 | room_modes_v2_schema | 1C2B1096930CEF0E01D431F97485A2ABF5208022D17E05DB8E3507990830F0F9 | VERIFIED_APPLIED | PO execution/postflight confirmation |
| 03 | room_commands_security | B30E82FF54116A08C3171677EC9419A7B4C3DDF1C23E93FDD34DD5D46553C79B | VERIFIED_APPLIED | PO execution/postflight confirmation |
| 04 | room_preparation_queue | DB5CAB906BE3409820CCFCEE3327200A55F57C80B717302DF8A7255ECF1F9270 | VERIFIED_APPLIED | PO execution/postflight confirmation |
| 05 | games_results_assignments | 8F05E146F67F3A80113E97929B8DEC3621AD97B178D86C9FBE3432FD58839EE6 | VERIFIED_APPLIED | PO execution/postflight confirmation |
| 06 | normal_match_rotation | 5E89A9E66A3057517EC7F232FD8788F3CF86717C4BFB1B63C86EE4BB21F48BFE | VERIFIED_APPLIED | PO execution/postflight confirmation |
| 07 | room_reads_legacy_compat | 2716AE37882A2279729DD810337823F0CB1601E96BB4CE142D80A6E64EA9C721 | VERIFIED_APPLIED | PO confirmation; live capability body matches |
| 09 (eighth) | admin_result_correction | C5F3B240EFADDC1B94CAA8961E77D99C3271B1B95275DB59F3A67EBD0CFC72F0 | VERIFIED_APPLIED | PO confirmation; live correction/guard bodies match |
| 08 (last) | room_modes_activation | 6D7DB3B850478FE6BC67FB40A7C0C75E96E7C9D15C9D528BC213297F05987D25 | VERIFIED_APPLIED | PO confirmation; all three live gates true |

Exact filenames: Backend db/migrations/20261130_<order>_<migration>.sql for01–08;09 is20261201_09_admin_result_correction.sql. All local SHA256 values reverified during finalization; applied SQL source is immutable. No automatic database migration replay is authorized by Git publication.
States: EXECUTING → COMMITTED_UNVERIFIED → VERIFIED_APPLIED only after evidence; errors ROLLED_BACK only after verification; lost response UNKNOWN, never blind retry.
PO accepts localhost UAT against real Supabase. Git release completed2026-12-01: Backend dev `58bbb3b8128cac80c1538e25b330fd3b8258a95e`, main `8b4e60a8885ad56e92f96e956c08f4018ee2c51b`; Frontend dev `e9bc6e1a8a7e813df57f5d942a5cad24bfc79686`, main `87be3e3426361727a303092a64226a3ae905a682`. Frontend PR/dev/main CI PASS; exact PR/run links and test counts are in [release closeout](ROOM_MODES_RELEASE_FINALIZATION.md). Git merges did not replay SQL or alter gates.

Deployed Vercel commit and hosted Preview/Production browser E2E remain unverified; HUY-38 remains In Review. Vercel is managed separately and is outside repository cleanup. Historical precheck/rollback guidance stays in [Production audit](ROOM_MODES_PRODUCTION_AUDIT.md). This documentation update does not change migration status, hashes or original execution evidence.
