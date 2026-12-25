import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { HEROES } from '../game-data'
import { getHeroPortrait, getHeroSplash, getHeroStage } from '../broadcast/v2/lineup/heroArt'
import { ROOM_DEMO_HEROES } from '../mocks/roomModes'
import { Bench } from '../components/domain/room-modes/Bench'
import { liveRoom, openRoom, signIn } from '../components/domain/room-modes/roomConsoleTestKit'
import { capture, intro, pairs, roomFeed, tournamentFeed, type Player } from './model'
import { Presentation, Stage } from './Presentation'
import type { Room } from '../competition/types'
import type { RoomV2State } from '../api/roomModesTypes'

const blue = {name:'Đội Xanh'}, red = {name:'Đội Đỏ'}
const feed = (state:RoomV2State) => roomFeed(state,blue,red)
beforeEach(()=>{ sessionStorage.clear(); localStorage.clear(); signIn('admin') })
afterEach(()=>{ cleanup(); vi.restoreAllMocks() })

it('runs ready, overview, five duels, assembly and holds all ten cards',async()=>{
  const room=await liveRoom()
  const gameId=(await room.game()).id
  const data=feed(await room.act({kind:'assign',gameId,mode:'automatic'}))
  const root=document.createElement('div')
  vi.useFakeTimers()
  try {
    const now=vi.spyOn(performance,'now').mockReturnValue(1000)
    const view=render(<Stage root={root} feed={data}/>)
    fireEvent.keyDown(window,{key:'1'})
    expect(root.querySelector('.ready')).not.toBeNull()
    now.mockReturnValue(6000)
    act(()=>vi.advanceTimersByTime(100))
    const lineup=root.querySelector('.obss-stage .obss-sc-lineup')!
    expect(lineup.getAttribute('data-phase')).toBe('overview')
    expect(lineup.querySelectorAll('.obss-du')).toHaveLength(5)
    for(let i=0;i<5;i++){
      now.mockReturnValue(10000+i*3000)
      act(()=>vi.advanceTimersByTime(100))
      expect(lineup.getAttribute('data-phase')).toBe('pair')
      expect(lineup.getAttribute('data-pair')).toBe(String(i))
      const names=Array.from(lineup.querySelectorAll(`.obss-du[data-i="${i}"] .obss-du-meta b`),b=>b.textContent)
      expect(names).toEqual(pairs(data.current.players)[i].players.map(p=>p.name))
    }
    now.mockReturnValue(25000)
    act(()=>vi.advanceTimersByTime(100))
    expect(root.querySelector('[data-intro=assembly]')).not.toBeNull()
    now.mockReturnValue(28000)
    act(()=>vi.advanceTimersByTime(40000))
    expect(root.querySelector('[data-intro=team]')).not.toBeNull()
    expect(lineup.getAttribute('data-phase')).toBe('team')
    expect(lineup.querySelectorAll('.obss-lc')).toHaveLength(10)
    expect(lineup.querySelector('.obss-ln-timer')).toBeNull()
    view.unmount()
  } finally {
    vi.restoreAllMocks()
    vi.useRealTimers()
  }
})

it('P04 pins the finished game through four substitutions and another start', async()=>{
  const room = await liveRoom(3)
  for(let i=0;i<4;i++) await room.act({kind:'add',name:'Dự bị '+i})
  const gameId = (await room.game()).id
  const initial = feed(await room.act({kind:'assign',mode:'automatic',gameId}))
  const take = capture(initial,null,2)!
  expect(capture(initial,take,3)).toBe(take)
  const confirmed = feed(await room.act({kind:'confirm',confirm:true,gameId,winner:'a',matchId:'FAKE_MATCH'}))
  const victory = capture(confirmed,take,3)!
  expect(victory.frame.score).toBe('1 – 0')
  expect(victory.frame.title).toBe('CHIẾN THẮNG')
  const winners = victory.frame.players.filter(p=>p.side==='a')
  expect(winners).toHaveLength(5)
  const prep = await room.act({kind:'prepare'})
  expect(capture(feed(prep),null,3)).toBeNull()
  for(const p of prep.currentPlayers.slice(0,4)) await room.act({kind:'requeue',memberId:p.member_id})
  const next = feed(await room.start())
  expect(capture(next,take,3)?.frame).toEqual(victory.frame)
  expect(capture(next,victory,1)).toBeNull()
  expect(next.current.number).toBe(2)
  expect(next.current.players.filter(p=>p.name.startsWith('Dự bị'))).toHaveLength(4)
  expect(capture(next,null,3)).toBeNull()
  expect(capture(next,null,2)?.frame.players).not.toEqual(take.frame.players)
  expect(JSON.stringify(victory)).not.toContain('FAKE_MATCH')
  const end = await room.act({kind:'confirm',confirm:true,gameId:next.game!,winner:'a',matchId:''})
  expect(capture(feed(end),null,3)?.frame.title).toBe('CHIẾN THẮNG CHUNG CUỘC')
  const fifo = await room.act({kind:'fifo'})
  expect(fifo.currentPlayers).toHaveLength(10)
  expect(new Set(fifo.currentPlayers.map(p=>p.member_id)).size).toBe(10)
})

it('P03 skips partial and ambiguous lanes, keeps the final frame indefinitely', ()=>{
  const a:Player={name:'A',hero:'Alice',side:'a',lane:'mid'}
  const b:Player={...a,name:'B',side:'b'}
  expect(pairs([a,b,a])).toHaveLength(0)
  expect(intro([a,{...b,hero:null}],9000).phase).toBe('assembly')
  expect(intro([a,b],0).phase).toBe('ready')
  expect(intro([a,b],5000).phase).toBe('overview')
  expect(intro([a,b],9000)).toMatchObject({phase:'pair',pairIndex:0})
  expect(intro([a,b],12000).phase).toBe('assembly')
  expect(intro([a,b],1000000).phase).toBe('team')
})

it('P05 only crowns the verified tournament winner',()=>{
  const r = {version:2,completed_games:[{game:{id:'g',game_no:1,winner:'a',assignments:[]},roster:{players:[]}}],
    official_score:{a:1,b:0},match:{team_a:'blue',team_b:'red',winner_id:'blue',best_of:1,finalized_at:'now',result_type:'PLAYED'}} as unknown as Room
  expect(tournamentFeed(r,blue,red).results.get('g')?.title).toBe('CHIẾN THẮNG CHUNG CUỘC')
  expect(tournamentFeed(r,blue,red,'blue').results.get('g')?.title).toBe('NHÀ VÔ ĐỊCH')
})

it('P01 only accepts the opened window and cleans up on loss of host access',async()=>{
  const data=feed(await (await liveRoom()).state())
  const open=vi.spyOn(window,'open').mockReturnValue(null)
  const view=render(<Presentation room="private" feed={data}/>)
  const launch=screen.getByRole('button',{name:'Trình chiếu'})
  fireEvent.click(launch)
  expect(screen.getByRole('link').getAttribute('href')).toBe('/presentation.html')
  const iframe=document.createElement('iframe')
  document.body.append(iframe)
  const root=iframe.contentDocument!.createElement('div')
  root.id='stage'
  iframe.contentDocument!.body.append(root)
  const child={opener:window,closed:false,focus:vi.fn(),name:open.mock.calls[0][1],document:iframe.contentDocument,location:{pathname:'/presentation.html'}}
  open.mockReturnValue(child as unknown as Window)
  fireEvent.click(launch)
  const ready=(origin:string)=>fireEvent(window,new MessageEvent('message',{origin,source:child as unknown as Window,data:'customaov:stage-ready'}))
  ready('https://wrong.invalid')
  expect(root.children.length).toBe(0)
  ready(location.origin)
  expect(root.querySelector('main')?.dataset.scene).toBe('1')
  fireEvent.click(launch)
  expect(child.focus).toHaveBeenCalledOnce()
  expect(open).toHaveBeenCalledTimes(2)
  view.unmount()
  expect(root.children.length).toBe(0)
  iframe.remove()
})

it('P02 and P06 respect skip, replay, hidden controls, game revision and keyboard isolation',async()=>{
  const room=await liveRoom(3)
  const gameId=(await room.game()).id
  const data=feed(await room.act({kind:'assign',gameId,mode:'automatic'}))
  const root=document.createElement('div')
  const now=vi.spyOn(performance,'now').mockReturnValue(1000)
  const view=render(<Stage root={root} feed={data}/>)
  const scene=()=>root.querySelector('main')?.dataset.scene
  fireEvent.keyDown(window,{key:'ArrowRight'})
  expect(scene()).toBe('2')
  fireEvent.click(root.querySelector('main')!,{detail:2})
  expect(root.querySelector('.ready')).not.toBeNull()
  now.mockReturnValue(2000)
  fireEvent.keyDown(window,{key:' '})
  expect(root.querySelector('.obss-sc-lineup')?.getAttribute('data-phase')).toBe('team')
  expect(root.querySelectorAll('.obss-lc')).toHaveLength(10)
  const first=root.querySelector('.obss-lc-art img')!
  const player=data.current.players.find(p=>getHeroSplash(p.hero)===first.getAttribute('src'))!
  expect(player).toBeTruthy()
  fireEvent.error(first)
  expect(root.querySelector('.obss-lc-art img')?.getAttribute('src')).toBe(getHeroPortrait(player.hero))
  now.mockReturnValue(3000)
  fireEvent.keyDown(window,{key:'2'})
  expect(scene()).toBe('2')
  now.mockReturnValue(4000)
  fireEvent.keyDown(window,{key:'h'})
  expect(root.querySelector('nav')).toBeNull()
  now.mockReturnValue(5000)
  fireEvent.keyDown(window,{key:'R'})
  expect(root.querySelector('.ready')).not.toBeNull()
  const result=feed(await room.act({kind:'confirm',confirm:true,winner:'a',gameId,matchId:''}))
  view.rerender(<Stage root={root} feed={result}/>)
  expect(scene()).toBe('2')
  view.rerender(<Stage root={root} feed={data}/>)
  now.mockReturnValue(6000)
  fireEvent.keyDown(window,{key:'2'})
  expect(scene()).toBe('3')
  expect(root.querySelectorAll('[data-won=true] article')).toHaveLength(5)
  expect(root.querySelectorAll('[data-won=false] article')).toHaveLength(5)
  view.unmount()
  expect(fireEvent.keyDown(window,{key:'1'})).toBe(true)
})

it('keeps one key listener across renders, so the key that wakes the bar is not lost',async()=>{
  const room=await liveRoom(3)
  const add=vi.spyOn(window,'addEventListener')
  render(<Stage root={document.createElement('div')} feed={feed(await room.state())}/>)
  const attached=()=>add.mock.calls.filter(([type])=>type==='keydown').length
  const before=attached()
  fireEvent.keyDown(window,{key:'h'})
  expect(attached()).toBe(before)
})

it.each([0,1,14,50,100])('B01 counts %i entries and preserves original positions',total=>{
  const ids=Array.from({length:total},(_,i)=>'Tên rất dài '+String(i+1))
  const props={ids,name:(id:string)=>id,avatar:()=>undefined,rank:()=>'',add:null}
  const v=render(<Bench {...props} phase="ingame"/>)
  const visible=v.container.querySelectorAll('.v3-faces [title]').length
  expect(visible).toBeLessThanOrEqual(5)
  if(total>visible) expect(screen.getByText('+'+(total-visible))).toBeTruthy()
  if(!total)return
  fireEvent.click(screen.getByText('Mở rộng'))
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'dài '+total}})
  v.rerender(<Bench {...props} ids={[...ids]} phase="ingame"/>)
  expect(screen.getByText('#'+total)).toBeTruthy()
  expect(within(screen.getByRole('list')).queryByRole('button')).toBeNull()
})

it('B02 kick leaves a slot while requeue fills it from the queue',async()=>{
  const room=await liveRoom(3)
  for(const name of ['Thay A','Thay B']) await room.act({kind:'add',name})
  const gameId=(await room.game()).id
  await room.act({kind:'confirm',gameId,winner:'a',confirm:true,matchId:''})
  const prep=await room.act({kind:'prepare'})
  const vacancy=prep.currentPlayers[1]
  const kicked=await room.act({kind:'kick',memberId:vacancy.member_id})
  expect(kicked.currentPlayers).toHaveLength(9)
  const first=kicked.queue.find(q=>q.status==='waiting')!
  const filled=await room.act({kind:'fill',memberId:first.member_id,slot:vacancy.slot,preparationId:prep.preparation!.id})
  expect(filled.currentPlayers).toHaveLength(10)
  const second=filled.queue.find(q=>q.status==='waiting')!
  const changed=await room.act({kind:'requeue',memberId:prep.currentPlayers[2].member_id})
  expect(changed.currentPlayers).toHaveLength(10)
  expect(changed.currentPlayers.some(p=>p.member_id===second.member_id)).toBe(true)
})

it('audits local art by stable hero id independently of the server selection',()=>{
  const missing=(lookup:typeof getHeroPortrait | typeof getHeroStage)=> HEROES
    .filter(hero=>!lookup(hero.catalogName ?? hero.name)).map(hero=>hero.id)
  expect(new Set(HEROES.map(h=>h.id)).size).toBe(HEROES.length)
  for(const hero of HEROES) {
    const name=hero.catalogName ?? hero.name
    expect(getHeroPortrait(hero.id)).toEqual(getHeroPortrait(name))
    expect(getHeroStage(hero.id)).toEqual(getHeroStage(name))
    expect(getHeroStage(hero.id)?.src).toBe(getHeroSplash(name))
  }
  expect(new Set(HEROES.map(h=>getHeroPortrait(h.id))).size).toBe(HEROES.length)
  expect(missing(getHeroPortrait)).toEqual([])
  expect(missing(getHeroSplash)).toEqual([])
  expect(ROOM_DEMO_HEROES.filter(h=>!getHeroStage(h))).toEqual([])
})

it('S01 omits the invite and lobby from Room, stage and copy failure',async()=>{
  const room=await liveRoom()
  const s=await room.act({kind:'lobby',gameId:(await room.game()).id,code:'979787'})
  const view=openRoom(room.id)
  fireEvent.click(await screen.findByText('Mời người chơi'))
  await screen.findByText('Không sao chép được.')
  for(const marker of [s.room.invite_code,'979787','/join/','/overlay?']){
    expect(view.container.innerHTML).not.toContain(marker)
    expect(JSON.stringify(feed(s).current)).not.toContain(marker)
  }
  expect(screen.queryByText(/Quản lý nguồn OBS/)).toBeNull()
  expect(screen.getAllByRole('button',{name:'Trình chiếu'})).toHaveLength(1)
})

it('refreshes scene 2 lineup for the current unfinished game while keeping finished games pinned',async()=>{
  const room=await liveRoom(3)
  const gameId=(await room.game()).id
  const before=feed(await room.state())
  const take=capture(before,null,2)!
  expect(take.frame.players.every(p=>p.hero===null)).toBe(true)
  const assigned=feed(await room.act({kind:'assign',gameId,mode:'automatic'}))
  const refreshed=capture(assigned,take,2)!
  expect(refreshed.frame.players.every(p=>Boolean(p.hero))).toBe(true)
  const confirmed=feed(await room.act({kind:'confirm',confirm:true,gameId,winner:'a',matchId:''}))
  const pinned=capture(confirmed,refreshed,2)!
  expect(pinned.frame).toBe(refreshed.frame)
})
