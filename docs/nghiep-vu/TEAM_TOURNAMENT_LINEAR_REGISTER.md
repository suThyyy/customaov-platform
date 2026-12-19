# Linear register — Team & Tournament Phase 01

Đã đọc lại 21/21 issue qua get_issue, xác minh project customAOV, status Todo và toàn bộ blockedBy theo kế hoạch. 11 BE, 7 FE, 3 QA. Không sửa issue cũ. Tất cả priority High; labels dùng convention hiện có.

| Issue | Nhóm | Deliverable | Blocked by |
|---|---|---|---|
| [HUY-39](https://linear.app/customaov/issue/HUY-39/team-and-tournament-be-xac-minh-nen-tang-va-chot-schemacontract-v11) | BE | Xác minh nền tảng và chốt schema/contract v1.1 | — |
| [HUY-40](https://linear.app/customaov/issue/HUY-40/team-and-tournament-be-team-creation-request-approval-va-identity) | BE | Team — creation request, approval và identity | HUY-39 |
| [HUY-41](https://linear.app/customaov/issue/HUY-41/team-and-tournament-be-team-addkick-captain-va-dissolution) | BE | Team — Add/Kick, Captain và dissolution | HUY-40 |
| [HUY-42](https://linear.app/customaov/issue/HUY-42/team-and-tournament-be-tournament-lifecycle-scopes-va-invitation) | BE | Tournament — lifecycle, scopes và invitation | HUY-39, HUY-40 |
| [HUY-43](https://linear.app/customaov/issue/HUY-43/team-and-tournament-be-registration-approval-va-live-roster-integrity) | BE | Registration — approval và live roster integrity | HUY-41, HUY-42 |
| [HUY-44](https://linear.app/customaov/issue/HUY-44/team-and-tournament-be-bracket-deterministic-se-va-de-generators) | BE | Bracket — deterministic SE và DE generators | HUY-42 |
| [HUY-45](https://linear.app/customaov/issue/HUY-45/team-and-tournament-be-bracket-group-fixtures-standings-va-qualifiers) | BE | Bracket — group fixtures, standings và qualifiers | HUY-44 |
| [HUY-46](https://linear.app/customaov/issue/HUY-46/team-and-tournament-be-bracket-placement-locking-va-match) | BE | Bracket — placement, locking và match configuration | HUY-43, HUY-44, HUY-45 |
| [HUY-47](https://linear.app/customaov/issue/HUY-47/team-and-tournament-be-tournament-room-isolation-create-or-get-va) | BE | Tournament Room — isolation, create-or-get và substitution | HUY-43, HUY-46 |
| [HUY-48](https://linear.app/customaov/issue/HUY-48/team-and-tournament-be-series-forfeit-progression-va-completion) | BE | Series — Forfeit, progression và completion | HUY-45, HUY-47 |
| [HUY-49](https://linear.app/customaov/issue/HUY-49/team-and-tournament-be-achievements-immutable-account-awards-va-reads) | BE | Achievements — immutable Account awards và reads | HUY-48 |
| [HUY-50](https://linear.app/customaov/issue/HUY-50/team-and-tournament-qa-backend-business-rls-concurrency-va-regression) | QA | Backend — business, RLS, concurrency và regression suite | HUY-49 |
| [HUY-51](https://linear.app/customaov/issue/HUY-51/team-and-tournament-qa-backend-review-migration-approval-va-accepted) | QA | Backend review, migration approval và accepted FE handoff | HUY-50 |
| [HUY-52](https://linear.app/customaov/issue/HUY-52/team-and-tournament-fe-accepted-contracts-adapters-mock-domain-va) | FE | Accepted contracts — adapters, Mock domain và realtime | HUY-51 |
| [HUY-53](https://linear.app/customaov/issue/HUY-53/team-and-tournament-fe-community-teams-directory-request-va-host) | FE | Community Teams — directory, request và Host review | HUY-52, HUY-40 |
| [HUY-54](https://linear.app/customaov/issue/HUY-54/team-and-tournament-fe-team-detail-members-captain-va-settings) | FE | Team detail — members, Captain và settings | HUY-53, HUY-41, HUY-43 |
| [HUY-55](https://linear.app/customaov/issue/HUY-55/team-and-tournament-fe-tournament-overview-configuration-va) | FE | Tournament overview, configuration và registration | HUY-52, HUY-42, HUY-43 |
| [HUY-56](https://linear.app/customaov/issue/HUY-56/team-and-tournament-fe-bracket-workspace-generate-placement-standings) | FE | Bracket workspace — generate, placement, standings và match detail | HUY-55, HUY-44, HUY-45, HUY-46 |
| [HUY-57](https://linear.app/customaov/issue/HUY-57/team-and-tournament-fe-tournament-room-lineup-substitutions-va-forfeit) | FE | Tournament Room — lineup, substitutions và Forfeit | HUY-52, HUY-47, HUY-48, HUY-56 |
| [HUY-58](https://linear.app/customaov/issue/HUY-58/team-and-tournament-fe-results-va-account-achievements) | FE | Results và Account achievements | HUY-52, HUY-49, HUY-56 |
| [HUY-59](https://linear.app/customaov/issue/HUY-59/team-and-tournament-qa-integration-acceptance-mock-supabase-responsive) | QA | Integration acceptance — Mock, Supabase, responsive và E2E | HUY-54, HUY-55, HUY-56, HUY-57, HUY-58 |

Coverage chi tiết trong description mỗi issue và [audit](TEAM_TOURNAMENT_PHASE01_AUDIT.md). HUY-39 bắt đầu Phase 02; HUY-51 là review/approval/runtime acceptance gate; toàn bộ FE phụ thuộc gate qua HUY-52. HUY-59 là E2E cuối. Không issue implementation nào được đánh dấu Done.
