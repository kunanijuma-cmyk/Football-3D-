import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameEngine } from './engine/GameEngine';
import { BallPhysics } from './football/ball/BallPhysics';

type Control = 'up' | 'down' | 'left' | 'right' | 'pass' | 'shoot' | 'sprint' | 'tackle' | 'switch';
import { createFormation } from './football/match/Formation';
import { MatchEngine } from './football/match/MatchEngine';
import type { MatchPlayer } from './football/match/MatchTypes';
import { PlayerAnimator } from './football/players/PlayerAnimator';

export default function App() {
  const mount = useRef<HTMLDivElement>(null);
  const startedRef = useRef(false);
  const controlsRef = useRef(new Set<Control>());
  const [score, setScore] = useState([0, 0]);
  const [clock, setClock] = useState(0);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!mount.current) return;
    const host = mount.current;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#9bb7c6');
    scene.fog = new THREE.Fog('#9bb7c6', 65, 145);
    const camera = new THREE.PerspectiveCamera(48, host.clientWidth / host.clientHeight, 0.1, 250);
    camera.position.set(0, 24, 34);
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xd9edff, 0x36552b, 2.0));
    const sun = new THREE.DirectionalLight(0xfff3d7, 3.2);
    sun.position.set(-25, 45, 18); sun.castShadow = false;
    sun.shadow.mapSize.set(1024, 1024); scene.add(sun);

    const mat = (color: string, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness });
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(112, 76), mat('#237b3e'));
    grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; scene.add(grass);
    for (let i = 0; i < 12; i++) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(112, 76 / 12), mat(i % 2 ? '#278443' : '#2d8b48'));
      stripe.rotation.x = -Math.PI / 2; stripe.position.set(0, 0.012, -38 + (i + .5) * (76 / 12)); scene.add(stripe);
    }
    const white = mat('#f4f5e9', 0.55);
    const line = (w:number,h:number,x:number,z:number) => { const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),white); m.rotation.x=-Math.PI/2; m.position.set(x,.035,z); scene.add(m); };
    line(112,.16,0,0); line(.16,76,0,0); line(112,.16,0,-38); line(112,.16,0,38); line(.16,76,-56,0); line(.16,76,56,0);
    const circle = new THREE.Mesh(new THREE.RingGeometry(9.05,9.22,64),white); circle.rotation.x=-Math.PI/2; circle.position.y=.04; scene.add(circle);
    const spot = new THREE.Mesh(new THREE.CircleGeometry(.22,24),white); spot.rotation.x=-Math.PI/2; spot.position.set(0,.045,0); scene.add(spot);
    for (const z of [-38,38]) {
      const box = new THREE.Mesh(new THREE.PlaneGeometry(40,16),white); box.rotation.x=-Math.PI/2; box.position.set(0,.03,z + (z<0?8:-8)); scene.add(box);
      const small = new THREE.Mesh(new THREE.PlaneGeometry(18,6),white); small.rotation.x=-Math.PI/2; small.position.set(0,.032,z + (z<0?3:-3)); scene.add(small);
      const goal = new THREE.Group();
      const postMat=mat('#f5f5f0',.35);
      for (const [x,y] of [[-3.7,0],[3.7,0],[-3.7,2.5],[3.7,2.5]] as number[][]) {
        const p=new THREE.Mesh(new THREE.BoxGeometry(.16,.16,.16),postMat); p.position.set(x,y,z<0?-40:40); goal.add(p);
      }
      const bar=new THREE.Mesh(new THREE.BoxGeometry(7.4,.16,.16),postMat); bar.position.set(0,2.5,z<0?-40:40); goal.add(bar);
      for(const x of [-3.7,3.7]){const p=new THREE.Mesh(new THREE.BoxGeometry(.16,2.5,.16),postMat);p.position.set(x,1.25,z<0?-40:40);goal.add(p);}
      scene.add(goal);
    }
    // Stadium bowl: four stepped stands around the pitch.
    const standMat=mat('#263b4d');
    for(let tier=0;tier<5;tier++){
      const y=3+tier*1.45, scale=1+tier*.035;
      for(const [x,z,sx,sz] of [[0,-49,125,13],[0,49,125,13],[-64,0,13,95],[64,0,13,95]] as number[][]){
        const stand=new THREE.Mesh(new THREE.BoxGeometry(sx*scale,1.35,sz*scale),standMat);
        stand.position.set(x,y,z); stand.castShadow=true; scene.add(stand);
      }
    }
    const crowdColors=['#e9e3d1','#d84b39','#e2b84e','#326bb0','#f4f4f4'];
    const crowd = new THREE.InstancedMesh(
      new THREE.BoxGeometry(.24,.48,.22),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .9 }),
      850,
    );
    const crowdDummy = new THREE.Object3D();
    for(let i=0;i<850;i++){
      const side=i%4, a=Math.random(), b=Math.random();
      const x=side<2?(a-.5)*118:(side===2?-1:1)*(61+b*9);
      const z=side<2?(side===0?-1:1)*(43+b*12):(a-.5)*82;
      crowdDummy.position.set(x,4.2+Math.floor(b*4)*1.4,z);
      crowdDummy.updateMatrix();
      crowd.setMatrixAt(i,crowdDummy.matrix);
      crowd.setColorAt(i,new THREE.Color(crowdColors[i%crowdColors.length]));
    }
    crowd.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
    scene.add(crowd);
    const playerMat=(color:string)=>mat(color,.62);
    const makePlayer=(x:number,z:number,color:string)=> {
      const group=new THREE.Group();
      const animatedLegs: THREE.Mesh[] = [], animatedArms: THREE.Mesh[] = [];
      const jersey=playerMat(color), skin=mat('#9b684b'), shorts=mat('#172331'), socks=mat('#f0f0e8'), boots=mat('#111820',.42);
      const body=new THREE.Mesh(new THREE.CapsuleGeometry(.43,.76,5,10),jersey);
      body.position.y=1.48; body.castShadow=true; group.add(body);
      const shortMesh=new THREE.Mesh(new THREE.CylinderGeometry(.36,.39,.42,12),shorts);
      shortMesh.position.y=.86; shortMesh.castShadow=true; group.add(shortMesh);
      const head=new THREE.Mesh(new THREE.SphereGeometry(.29,16,12),skin);
      head.position.y=2.34; head.castShadow=true; group.add(head);
      const hair=new THREE.Mesh(new THREE.SphereGeometry(.295,12,8,0,Math.PI*2,0,Math.PI*.48),mat('#202020'));
      hair.position.y=2.42; group.add(hair);
      for(const side of [-1,1]){
        const sleeve=new THREE.Mesh(new THREE.CapsuleGeometry(.15,.36,3,7),jersey);
        sleeve.position.set(side*.48,1.67,0); sleeve.rotation.z=side*.38; group.add(sleeve);
        const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.105,.42,3,6),skin);
        arm.position.set(side*.59,1.3,0); arm.rotation.z=side*.12; group.add(arm); animatedArms.push(arm);
        const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.145,.58,4,7),shorts);
        leg.position.set(side*.2,.47,0); group.add(leg); animatedLegs.push(leg);
        const sock=new THREE.Mesh(new THREE.CylinderGeometry(.105,.12,.28,10),socks);
        sock.position.set(side*.2,.18,0); group.add(sock);
        const boot=new THREE.Mesh(new THREE.BoxGeometry(.22,.13,.38),boots);
        boot.position.set(side*.2,.075,-.08); group.add(boot);
      }
      group.userData.animationParts = { legs: animatedLegs, arms: animatedArms };
      group.position.set(x,0,z); scene.add(group); return group;
    };
    const matchPlayers: MatchPlayer[] = [];
    for (const team of [0, 1] as const) {
      const slots = createFormation(team);
      slots.forEach((slot, index) => {
        const position = new THREE.Vector3(slot.x, 0, slot.z);
        const color = team === 0 ? '#f0f0e8' : '#d93636';
        const mesh = makePlayer(position.x, position.z, color);
        matchPlayers.push({
          id: 'team-' + team + '-player-' + (index + 1),
          team,
          role: slot.role,
          mesh,
          home: position.clone(),
          velocity: new THREE.Vector3(),
          maxSpeed: slot.role === 'GK' ? 4.2 : 6.8,
          stamina: 1,
          actionCooldown: 0,
        });
      });
    }
    const ball=new THREE.Mesh(new THREE.SphereGeometry(.38,20,16),new THREE.MeshStandardMaterial({color:'#f8f8f4',roughness:.45}));
    ball.position.set(1,.38,3); ball.castShadow=true; scene.add(ball);

    const simulation = new GameEngine();
    const ballPhysics = new BallPhysics(ball, .38);
    const matchEngine = new MatchEngine(matchPlayers, ball, ballPhysics);
    const playerAnimator = new PlayerAnimator();
    let displayedHomeScore = 0;
    let displayedAwayScore = 0;
    let displayedClock = 0;
    let frame=0;
    let raf=0;
    let lastFrameTime=performance.now();

    const onKey=(e:KeyboardEvent,down:boolean)=>{
      const map:Record<string,Control>={w:'up',ArrowUp:'up',s:'down',ArrowDown:'down',a:'left',ArrowLeft:'left',d:'right',ArrowRight:'right',Shift:'sprint',j:'pass',k:'shoot',l:'tackle',q:'switch'};
      const c=map[e.key];
      if(c){e.preventDefault();down?controlsRef.current.add(c):controlsRef.current.delete(c);}
    };
    const keydown=(e:KeyboardEvent)=>onKey(e,true), keyup=(e:KeyboardEvent)=>onKey(e,false);
    window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup);
    const resize=()=>{camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();renderer.setSize(host.clientWidth,host.clientHeight);};
    const observer=new ResizeObserver(resize);observer.observe(host);

    const animate=()=>{
      raf=requestAnimationFrame(animate);
      const now=performance.now();
      const frameDelta=(now-lastFrameTime)/1000;
      lastFrameTime=now;
      frame++;
      if (startedRef.current) simulation.update(frameDelta,(delta)=>{
        const snapshot = matchEngine.update(delta, {
          moveX: Number(controlsRef.current.has('right')) - Number(controlsRef.current.has('left')),
          moveY: Number(controlsRef.current.has('down')) - Number(controlsRef.current.has('up')),
          sprint: controlsRef.current.has('sprint'),
          passPressed: controlsRef.current.has('pass'),
          shootPressed: controlsRef.current.has('shoot'),
          tacklePressed: controlsRef.current.has('tackle'),
          switchPressed: controlsRef.current.has('switch'),
        });
        controlsRef.current.delete('pass'); controlsRef.current.delete('shoot'); controlsRef.current.delete('tackle'); controlsRef.current.delete('switch');
        if (snapshot.homeScore !== displayedHomeScore || snapshot.awayScore !== displayedAwayScore) {
          displayedHomeScore = snapshot.homeScore; displayedAwayScore = snapshot.awayScore;
          setScore([displayedHomeScore, displayedAwayScore]);
        }
        const wholeSeconds = Math.floor(snapshot.elapsedSeconds);
        if (wholeSeconds !== displayedClock) { displayedClock = wholeSeconds; setClock(wholeSeconds); }
      });
      for (const player of matchPlayers) playerAnimator.update(player.mesh, player.velocity.length(), now / 1000);
      const activePlayer = matchEngine.controlledPlayer;

      camera.position.lerp(new THREE.Vector3(activePlayer.mesh.position.x*.38,24,activePlayer.mesh.position.z+34),.035);
      camera.lookAt(activePlayer.mesh.position.x*.3,0,activePlayer.mesh.position.z-5);
      renderer.render(scene,camera);
    };
    animate();
    const cleanup=()=>{
      cancelAnimationFrame(raf);observer.disconnect();
      window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);
      scene.traverse(object=>{
        const mesh=object as THREE.Mesh;
        if(mesh.geometry) mesh.geometry.dispose();
        const material=mesh.material;
        if(Array.isArray(material)) material.forEach(item=>item.dispose());
        else if(material) material.dispose();
      });
      renderer.dispose();
      if(renderer.domElement.parentElement===host)host.removeChild(renderer.domElement);
    };
    return cleanup;
  },[]);

  const press=(c:Control,down:boolean)=>{
    if (down) controlsRef.current.add(c); else controlsRef.current.delete(c);
  };
  const fmt=(s:number)=>`${String(Math.floor(s/60)).padStart(2,'0')}:${String(Math.floor(s%60)).padStart(2,'0')}`;
  return <main className="game-shell">
    <div className="scene" ref={mount}/>
    <header className="topbar"><div className="brand"><span className="brand-mark">F3</span><span>FOOTBALL <b>3D</b></span></div><div className="scoreboard"><span>HOME</span><strong>{score[0]} : {score[1]}</strong><span>AWAY</span><small>{fmt(clock)}</small></div></header>
    {!started&&<div className="welcome"><div className="eyebrow">NEXT GENERATION FOOTBALL</div><h1>THE GAME<br/><em>STARTS HERE.</em></h1><p>3D stadium • Live match camera • Touch controls</p><button className="start" onClick={()=>{startedRef.current=true;setStarted(true);}}>KICK OFF <span>→</span></button></div>}
    <div className="match-tag">EXHIBITION MATCH <span>•</span> 90 MIN</div>
    <div className="controls">
      <div className="dpad">
        <button onPointerDown={()=>press('up',true)} onPointerUp={()=>press('up',false)} onPointerLeave={()=>press('up',false)} onPointerCancel={()=>press('up',false)}>▲</button>
        <div><button onPointerDown={()=>press('left',true)} onPointerUp={()=>press('left',false)} onPointerLeave={()=>press('left',false)} onPointerCancel={()=>press('left',false)}>◀</button><button onPointerDown={()=>press('down',true)} onPointerUp={()=>press('down',false)} onPointerLeave={()=>press('down',false)} onPointerCancel={()=>press('down',false)}>▼</button><button onPointerDown={()=>press('right',true)} onPointerUp={()=>press('right',false)} onPointerLeave={()=>press('right',false)} onPointerCancel={()=>press('right',false)}>▶</button></div>
      </div>
      <div className="actions"><button className="sprint" onPointerDown={()=>press('sprint',true)} onPointerUp={()=>press('sprint',false)} onPointerLeave={()=>press('sprint',false)} onPointerCancel={()=>press('sprint',false)}>SPRINT</button><button className="pass" onPointerDown={()=>press('pass',true)} onPointerUp={()=>press('pass',false)} onPointerLeave={()=>press('pass',false)} onPointerCancel={()=>press('pass',false)}>PASS</button><button className="shoot" onPointerDown={()=>press('shoot',true)} onPointerUp={()=>press('shoot',false)} onPointerLeave={()=>press('shoot',false)} onPointerCancel={()=>press('shoot',false)}>SHOOT</button><button className="tackle" onPointerDown={()=>press('tackle',true)} onPointerUp={()=>press('tackle',false)} onPointerLeave={()=>press('tackle',false)} onPointerCancel={()=>press('tackle',false)}>TACKLE</button><button className="switch" onPointerDown={()=>press('switch',true)} onPointerUp={()=>press('switch',false)} onPointerLeave={()=>press('switch',false)} onPointerCancel={()=>press('switch',false)}>SWITCH</button></div>
    </div>
    <footer className="hint">11 VS 11 <span>•</span> MOVE <span>•</span> PASS <span>•</span> SHOOT <span>•</span> TACKLE <span>•</span> SWITCH</footer>
  </main>;
}
