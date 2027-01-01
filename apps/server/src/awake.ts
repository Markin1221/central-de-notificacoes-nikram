const hour = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: 'numeric', hourCycle: 'h23' });

/** 12:00 to 16:59 in São Paulo. */
export const isAwakeTime = (d: Date) => { const h = Number(hour.format(d)); return h >= 12 && h < 17; };
