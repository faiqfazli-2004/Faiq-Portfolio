export const players = {
  turntable: { title:'Turntable', item:'record', cover:'sleeve', collection:'Records', archive:'VINYL' },
  cassette: { title:'Cassette', item:'tape', cover:'cassette case', collection:'Cassettes', archive:'CASSETTE' },
  cd: { title:'CD Player', item:'disc', cover:'jewel case', collection:'CDs', archive:'CD' },
} as const;
export type Player = keyof typeof players;
export type Deck = Exclude<Player,'turntable'>;
export type PlayerChoice = {
  current: Player;
  requested: Player;
  failed?: Player;
};
export const defaultPlayer:PlayerChoice = { current:'turntable', requested:'turntable' };

export const finishIds=['A','B','C'] as const;
export type Finish=typeof finishIds[number];
export type PlayerFinishes=Record<Player,Finish>;
export const defaultFinishes:PlayerFinishes={turntable:'A',cassette:'A',cd:'A'};
export const finishKey='faiq.playerFinishes';

const graphite={name:'Graphite',colour:'#393837'};
const silver={name:'Brushed silver',colour:'#deded7'};
const smoked={name:'Smoked champagne',colour:'#99816c'};
export const finishes={
  turntable:{A:graphite,B:silver,C:smoked},
  cassette:{A:silver,B:graphite,C:smoked},
  cd:{A:{name:'Champagne silver',colour:'#e9dcc6'},B:graphite,C:smoked},
};

export function savedFinishes(value:string|null):PlayerFinishes {
  const result={...defaultFinishes};
  if(!value)return result;
  try{
    const saved=JSON.parse(value);
    for(const player of Object.keys(players) as Player[]){
      if(finishIds.includes(saved?.[player]))result[player]=saved[player];
    }
  }catch{/* Ignore unreadable settings. */}
  return result;
}

export const transports = {
  play:'Play', pause:'Pause', toggle:'Play / pause', stop:'Stop', eject:'Eject',
  rewind:'Rewind 10 seconds', forward:'Forward 10 seconds', previous:'Previous track', next:'Next track',
};
export type Transport = keyof typeof transports;
export function isTransport(id:string):id is Transport {
  return Object.hasOwn(transports,id);
}

export function elapsedTime(seconds:number) {
  const t = Number.isFinite(seconds) ? Math.min(5999,Math.max(0,Math.floor(seconds))) : 0;
  return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
}

// Clockwise from the top, then the middle bar. The export uses the same
// seven cell addresses per digit on both decks, followed by the tape meters.
const segments=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
export function readout(format:Deck,track:number,seconds:number) {
  const time=elapsedTime(seconds).replace(':','');
  const digits=format==='cd'?String(track).padStart(2,'0')+time:time;
  return Array.from(digits,digit=>segments[Number(digit)]);
}
