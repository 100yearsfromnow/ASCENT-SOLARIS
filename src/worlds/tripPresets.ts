export interface TripPreset {
  id: string;
  gravity: number; // Earth multiples, distinct from World.gravity in m/s²
  palette: [string,string,string,string];
  shader: string;
  baseIntensity: number;
  maxIntensity: number;
}

function preset(id:string, gravity:number, palette:TripPreset['palette'], shader:string,
                baseIntensity=.55, maxIntensity=1): TripPreset {
  return {id, gravity, palette, shader, baseIntensity, maxIntensity};
}

export const trips: Record<string, TripPreset> = {
  earth: preset('earth',1,['#1F3BFF','#FF2FA8','#2A0E4F','#4DFFC3'],'aurora_shear'),
  moon: preset('moon',.17,['#C9CCD6','#050208','#EDEBC2','#14093A'],'phosphor_solarize'),
  mars: preset('mars',.38,['#7A1E2C','#C44569','#6B2FD1','#2E6BFF'],'chromatic_echo'),
  mercury: preset('mercury',.38,['#FFB800','#7A00FF','#120D0A','#FF1766'],'corona_kaleido'),
  venus: preset('venus',.9,['#C6FF00','#FFB300','#6B7A1E','#5A1846'],'oil_refract'),
  vesta: preset('vesta',.025,['#F2EEE3','#1B1464','#C77DFF','#07051A'],'comet_lattice'),
  io: preset('io',.18,['#FFE600','#9E0B2B','#050303','#F5E9C8'],'mandala_pulse'),
  titan: preset('titan',.14,['#D9A21B','#0F6E75','#3B2414','#E8C98A'],'caustic_ripple'),
  iapetus: preset('iapetus',.02,['#FFFDF2','#0D0D0F','#00F0FF','#FF00C8'],'op_polarity'),
  miranda: preset('miranda',.008,['#4A6FA5','#B9A7FF','#B6FF00','#0E1230'],'escher_tunnel'),
  triton: preset('triton',.08,['#FFC2D9','#7DF9FF','#2B2BD6','#F4FBFF'],'prism_shatter'),
  pluto: preset('pluto',.06,['#020206','#00FFC6','#8A2BFF','#FFF6B0'],'uv_biolum'),
};
