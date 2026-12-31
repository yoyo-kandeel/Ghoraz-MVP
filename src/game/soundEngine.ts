import { engineProfile,sampleMix } from './engineAudioProfile';
import type { DrivetrainFrame } from './drivetrain';
import type { CarTuningConfig,HornPresetId } from './config/garageTuningSpec';
export interface SoundFrame {
  carId:string; speedKmh:number; throttle:number; drifting:boolean; horn:boolean;
  drive:DrivetrainFrame; tuning:CarTuningConfig; inside:boolean; shoulder:boolean; brake:number; reverse:boolean;
  traffic:readonly {distance:number;pan:number;speed:number}[];
}
const horns:Record<HornPresetId,[number,number]>={standard:[410,495],sport_twin:[480,615],classic:[330,440],air_horn:[200,270]};
interface Voice{osc:OscillatorNode;out:GainNode;pan:StereoPannerNode;}
export function createSoundEngine(){
  let ctx:AudioContext|null=null,master:GainNode,engineFilter:BiquadFilterNode;
  let layers:{osc:OscillatorNode;out:GainNode}[]=[],hornsOsc:OscillatorNode[]=[],hornGain:GainNode;
  let tyre:GainNode,wind:GainNode,road:GainNode,turbo:GainNode,turboFilter:BiquadFilterNode,noiseBuffer:AudioBuffer,npc:Voice[]=[];
  let sampleVoices:{source:AudioBufferSourceNode;out:GainNode}[]=[];
  let sampleReady=false;
  let muted=false,preview:{kind:'horn'|'engine';until:number;tuning:CarTuningConfig}|null=null;
  const gain=(value:number,to:AudioNode=master)=>{const g=ctx!.createGain();g.gain.value=value;g.connect(to);return g;};
  const osc=(type:OscillatorType,freq:number,to:AudioNode)=>{const o=ctx!.createOscillator();o.type=type;o.frequency.value=freq;o.connect(to);o.start();return o;};
  const noise=(type:BiquadFilterType,freq:number,q:number)=>{const src=ctx!.createBufferSource(),filter=ctx!.createBiquadFilter(),out=gain(0);src.buffer=noiseBuffer;src.loop=true;filter.type=type;filter.frequency.value=freq;filter.Q.value=q;src.connect(filter).connect(out);src.start();return {out,filter};};
  const unlock=()=>{
    if(ctx){if(ctx.state==='suspended')void ctx.resume().catch(()=>{});return;}
    try{
      ctx=new AudioContext();master=ctx.createGain();master.gain.value=muted?0:.78;const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-18;limiter.ratio.value=4;master.connect(limiter).connect(ctx.destination);
      engineFilter=ctx.createBiquadFilter();engineFilter.type='lowpass';engineFilter.frequency.value=900;engineFilter.Q.value=.6;engineFilter.connect(master);
      layers=[['sine',35],['triangle',70],['sawtooth',105]].map(([type,f])=>{const out=gain(0,engineFilter),o=osc(type as OscillatorType,f as number,out);return {osc:o,out};});
      hornGain=gain(0);hornsOsc=[osc('triangle',410,hornGain),osc('triangle',495,hornGain)];
      noiseBuffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);const samples=noiseBuffer.getChannelData(0);for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      tyre=noise('bandpass',1350,3).out;wind=noise('lowpass',950,.45).out;road=noise('bandpass',250,.8).out;
      const boost=noise('bandpass',2000,6);turbo=boost.out;turboFilter=boost.filter;
      npc=Array.from({length:3},()=>{const pan=ctx!.createStereoPanner();pan.connect(master);const out=gain(0,pan),o=osc('triangle',65,out);return {osc:o,out,pan};});
      const context=ctx;
      // Non-blocking, original generated engine-effect loops. Keep procedural audio as fallback.
      void Promise.all(['idle','mid','high'].map(async key=>{
        const response=await fetch(import.meta.env.BASE_URL+'audio/engine-'+key+'.ogg');
        if(!response.ok)throw Error('Engine sample missing');
        return context.decodeAudioData(await response.arrayBuffer());
      })).then(buffers=>{
        sampleVoices=buffers.map(buffer=>{const source=context.createBufferSource(),out=gain(0,engineFilter);source.buffer=buffer;source.loop=true;source.connect(out);source.start();return {source,out};});sampleReady=true;
      }).catch(()=>{sampleReady=false;});
      void ctx.resume().catch(()=>{});
    }catch(e){console.warn('تعذر تشغيل الصوت',e);ctx=null;}
  };
  addEventListener('keydown',unlock);addEventListener('pointerdown',unlock);
  const burst=(hz:number,seconds:number,volume:number,type:OscillatorType='triangle')=>{
    if(!ctx)return;const t=ctx.currentTime,out=gain(volume),o=osc(type,hz,out);
    o.frequency.exponentialRampToValueAtTime(Math.max(20,hz*.65),t+seconds);out.gain.exponentialRampToValueAtTime(.0001,t+seconds);o.stop(t+seconds);o.onended=()=>{o.disconnect();out.disconnect();};
  };
  const airBurst=(volume:number,seconds:number)=>{
    if(!ctx)return;const t=ctx.currentTime,out=gain(volume),src=ctx.createBufferSource(),filter=ctx.createBiquadFilter();src.buffer=noiseBuffer;filter.type='bandpass';filter.frequency.value=1450;filter.Q.value=.8;src.connect(filter).connect(out);out.gain.exponentialRampToValueAtTime(.0001,t+seconds);src.start();src.stop(t+seconds);src.onended=()=>{src.disconnect();filter.disconnect();out.disconnect();};
  };
  return {
    toggleMute(){muted=!muted;if(ctx)master.gain.setTargetAtTime(muted?0:.78,ctx.currentTime,.03);return muted;},
    previewHorn(tuning:CarTuningConfig){unlock();preview={kind:'horn',until:performance.now()+650,tuning};},
    previewEngine(tuning:CarTuningConfig){unlock();preview={kind:'engine',until:performance.now()+1800,tuning};},
    update(f:SoundFrame){
      if(!ctx)return;const t=ctx.currentTime,p=preview&&performance.now()<preview.until?preview:null;
      const tune=p?.tuning??f.tuning,load=p?.kind==='engine'?.8:f.throttle,rpm=p?.kind==='engine'?2500+2300*Math.sin((p.until-performance.now())/1800*Math.PI):f.drive.rpm;
      const exhaust=tune.exhaustProfile==='stock'?1:tune.exhaustProfile==='sport'?1.35:1.65;
      const profile=engineProfile(f.carId),fundamental=rpm/120*profile.cylinders/4,boost=p?.kind==='engine'?tune.turboLevel/3*.8:f.drive.boost;
      for(const [i,l] of layers.entries()){
        l.osc.frequency.setTargetAtTime(fundamental*[2,4,6][i],t,.045);
        l.out.gain.setTargetAtTime(([.055,.032,.012][i]*(.5+load*.8))*exhaust*(f.inside?.8:1)*(sampleReady?.40:1)*profile.weight,t,.055);
      }
      const blend=sampleMix(rpm,load);
      sampleVoices.forEach((v,i)=>{
        v.out.gain.setTargetAtTime(blend[i]*.50*exhaust*profile.weight*(f.inside?.78:1),t,.12);
        v.source.playbackRate.setTargetAtTime(Math.max(.55,Math.min(1.65,rpm/[850,2750,4650][i]*profile.pitch)),t,.085);
      });
      engineFilter.frequency.setTargetAtTime((350+rpm*.12+load*650)*(f.inside?.75:1),t,.075);
      turbo.gain.setTargetAtTime(boost*.075,t,.09);turboFilter.frequency.setTargetAtTime(1100+boost*1800,t,.09);
      const h=horns[tune.hornPreset];hornsOsc.forEach((o,i)=>o.frequency.setTargetAtTime(h[i],t,.02));
      hornGain.gain.setTargetAtTime(f.horn||p?.kind==='horn'?.14:0,t,.012);
      tyre.gain.setTargetAtTime(f.drifting?Math.min(.18,f.speedKmh/400):0,t,.045);
      wind.gain.setTargetAtTime(Math.min(.14,Math.max(0,f.speedKmh-25)/1400)*(f.inside?.45:1),t,.16);
      road.gain.setTargetAtTime(Math.min(.09,f.speedKmh/2000)*(f.shoulder?2.3:1)*(1+f.brake*.5),t,.08);
      if(f.drive.shifted&&f.throttle>.3)burst(85,.12,.025,'sine');
      if(f.drive.lifted){if(tune.turboLevel>0)airBurst(.04*tune.turboLevel,.22);if(tune.exhaustProfile==='race_burble'&&f.speedKmh>35)burst(100,.13,.035,'triangle');}
      npc.forEach((v,i)=>{const car=f.traffic[i];v.out.gain.setTargetAtTime(car?Math.min(.025,1/Math.max(20,car.distance)**1.22)*(.7+car.speed/160)*(f.inside?.45:1):0,t,.12);v.pan.pan.setTargetAtTime(car?.pan??0,t,.09);v.osc.frequency.setTargetAtTime(45+(car?.speed??0)*.65,t,.1);});
    },
    nearMiss:(combo:number)=>burst(520+Math.min(combo,12)*70,.25,.14),
    crash:()=>{burst(62,.42,.13,'triangle');airBurst(.12,.28);},
    warning:()=>burst(320,.18,.045),
  };
}
