// Superseded by scripts/e2e-room-flow.mjs: this script targets the Room UI before the room.html redesign (December 2026) and no longer passes. Kept as historical evidence referenced by docs/product/ROOM_MODES_LOCAL_REVIEW.md.
// Local Mock browser acceptance only. Refuses hosted URLs and blocks every Supabase request.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const target=new URL(process.argv[2]??'http://127.0.0.1:5186');
if(!['127.0.0.1','localhost'].includes(target.hostname)||target.protocol!=='http:')throw Error('Loopback Mock server required');
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({reducedMotion:'reduce'});
await context.addInitScript(()=>{localStorage.setItem('customaov.mockLoggedIn','1');sessionStorage.setItem('customaov.mockRole','admin')});
const forbidden=[],errors=[];
await context.route('**/*',route=>{if(/supabase\.(co|in)/.test(new URL(route.request().url()).hostname)){forbidden.push(route.request().url());return route.abort()}return route.continue()});
const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
const click=async label=>{
 const room=new URL(page.url()).pathname.split('/').at(-1);
 const before=await page.evaluate(id=>JSON.parse(localStorage.getItem('customaov.room-modes-demo.v2')??'null')?.rooms[id]?.version,room);
 await page.getByRole('button',{name:label,exact:true}).click();
 if(['Chuẩn bị đội hình','Chuẩn bị ván tiếp','Chia và lưu đội hình','Bắt đầu trận','Tự động Tướng/Đường','Giữ đội hình','Đổi chỗ','Điền vị trí trống'].includes(label))
  await page.waitForFunction(({room,before})=>JSON.parse(localStorage.getItem('customaov.room-modes-demo.v2')).rooms[room].version>before,{room,before});
};
const store=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('customaov.room-modes-demo.v2')));
let checks=0;
const verify=(actual,expected)=>{assert.deepEqual(actual,expected);checks++};
async function create(bo=null,count=12){
 await page.goto(new URL('/rooms/new',target).href);
 await page.getByText('Dữ liệu thử nghiệm lưu trên trình duyệt, không ghi Supabase.').waitFor();
 await page.getByLabel('Tên phòng',{exact:true}).fill(`QA ${bo?`BO${bo}`:'Thường'} ${count}`);
 if(bo){await page.getByLabel('Chế độ phòng').selectOption('COMPETITIVE');await page.getByLabel('Thể thức').selectOption(String(bo))}
 for(let i=0;i<3;i++)await click('Tiếp tục');await click('Tạo phòng');
 await page.getByRole('heading',{name:'Tham gia phòng',exact:true}).waitFor();
 const room=new URL(page.url()).pathname.split('/').at(-1);
 for(let i=0;i<count;i++){
  await page.getByLabel('Tên người chơi khách',{exact:true}).fill(`Người ${i+1}`);await click('Thêm vào hàng chờ');
  await page.getByRole('heading',{name:`Hàng chờ (${i+1})`,exact:true}).waitFor();
 }
 return room;
}
async function start(){await click('Chia và lưu đội hình');await page.getByRole('button',{name:'Bắt đầu trận',exact:true}).waitFor();await click('Bắt đầu trận');await page.getByLabel('Match ID',{exact:true}).waitFor()}
async function finish(matchId){verify(await page.getByRole('checkbox').isChecked(),false);await click('Tự động Tướng/Đường');await page.getByLabel('Match ID',{exact:true}).fill(matchId);await page.getByRole('checkbox').check();await click('Xác nhận kết quả');await page.getByRole('dialog').getByRole('button',{name:'Xác nhận',exact:true}).click();await page.getByLabel('Match ID',{exact:true}).waitFor({state:'detached'})}
try{
 for(const bo of [1,3,5,7]){
  const room=await create(bo);await click('Chuẩn bị đội hình');let firstRoster;
  for(let i=0;i<Math.floor(bo/2)+1;i++){
   if(i)await click('Chuẩn bị ván tiếp');await start();
   const before=(await store()).rooms[room],g=before.games.at(-1);
   if(!i)firstRoster=JSON.stringify(before.gamePlayers.filter(p=>p.game_id===g.id));
   await finish(`${room}-G${i+1}`);
   const s=(await store()).rooms[room];verify(s.series.blue_wins,i+1);
   verify(JSON.stringify(s.gamePlayers.filter(p=>p.game_id===s.games[0].id)),firstRoster);
  }
  verify((await store()).rooms[room].room.phase_v2,'SERIES_COMPLETE');
 }
 for(const count of [0,7,10,20]){
  const room=await create(null,10+count);await click('Chuẩn bị đội hình');await start();await finish(`${room}-normal`);
  const before=await store(),game=before.rooms[room].games[0],snapshot=JSON.stringify(before.history[game.id]);
  // History deep link must survive refresh and stay independent of live rotation.
  await page.getByRole('button',{name:new RegExp(`${room}-normal`)}).click();await page.reload();await page.getByRole('heading',{name:'Chi tiết trận',exact:true}).waitFor();
  verify((await page.getByText('Đã khóa kết quả',{exact:false}).count())>0,true);
  if(count===0){await click('Giữ đội hình');verify((await store()).rooms[room].currentPlayers.length,10);await start();await finish(`${room}-normal-2`)}
  await click('Làm mới đội hình');await page.getByRole('dialog').getByRole('button',{name:'Xác nhận',exact:true}).click();
  await page.getByRole('heading',{name:`Đội hình chuẩn bị (${Math.min(count,10)}/10)`,exact:true}).waitFor();
  const after=await store();verify(after.rooms[room].members.filter(m=>m.status==='active').length,count);verify(JSON.stringify(after.history[game.id]),snapshot);
 }
 // A waiting participant remains a member after swap; Kick leaves a vacancy until explicit fill.
 const room=await create(null,12);await click('Chuẩn bị đội hình');await click('Chia và lưu đội hình');
 const initial=(await store()).rooms[room],first=initial.currentPlayers[0].member_id,waiting=initial.queue.filter(q=>q.status==='waiting');
 await page.getByLabel('Người được chọn').selectOption(first);await page.getByLabel('Người đổi / thêm vào').selectOption(waiting[1].member_id);await click('Đổi chỗ');
 verify((await store()).rooms[room].queue.filter(q=>q.status==='waiting').map(q=>q.member_id),[waiting[0].member_id,first]);
 await click('Mời người đã chọn ra');await page.getByRole('dialog').getByRole('button',{name:'Xác nhận',exact:true}).click();await page.getByRole('heading',{name:'Đội hình chuẩn bị (9/10)',exact:true}).waitFor();
 await page.getByLabel('Người đổi / thêm vào').selectOption(first);await click('Điền vị trí trống');await page.getByRole('heading',{name:'Đội hình chuẩn bị (10/10)',exact:true}).waitFor();
 for(const width of [390,768,1280,1440]){await page.setViewportSize({width,height:900});verify(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)}
 verify(forbidden.length,0);verify(errors,[]);
 console.log(`PASS: ${checks} Mock browser assertions; BO1/3/5/7, NORMAL 0/7/10/20, Keep/Refresh, swap/kick/fill, history refresh, 390/768/1280/1440, no Supabase requests.`);
}finally{await context.close();await browser.close()}
