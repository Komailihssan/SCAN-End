import { describe, it, expect } from 'vitest';
import { Elm } from '../src/core/elm.js';
import { Vehicle, MODULES } from '../src/core/vehicle.js';
import { createSimTransport, createSimCar } from '../src/core/sim.js';
import { decodeDtc, parseDtcPayload, parseUdsDtc, supportedFromMask, decodePid } from '../src/core/obd.js';
import { assemble } from '../src/core/isotp.js';

describe('decoders', () => {
  it('decodes DTC bytes', () => {
    expect(decodeDtc(0x04, 0x20)).toBe('P0420');
    expect(decodeDtc(0x41, 0x23)).toBe('C0123');
    expect(decodeDtc(0xc1, 0x40)).toBe('U0140');
    expect(decodeDtc(0x93, 0x18)).toBe('B1318');
  });
  it('parses CAN and non-CAN mode 03', () => {
    expect(parseDtcPayload([0x43, 0x02, 0x04, 0x20, 0x01, 0x71], true)).toEqual(['P0420', 'P0171']);
    expect(parseDtcPayload([0x43, 0x04, 0x20, 0x00, 0x00, 0x00, 0x00], false)).toEqual(['P0420']);
  });
  it('parses UDS 19 02', () => {
    const r = parseUdsDtc([0x59, 0x02, 0xff, 0x40, 0x35, 0x11, 0x2f]);
    expect(r[0]).toMatchObject({ code: 'C0035', ftb: '11', active: true, confirmed: true });
  });
  it('decodes PIDs and masks', () => {
    expect(decodePid(0x0c, [0x1a, 0xf8])).toBe(1726);
    expect(decodePid(0x05, [0x7b])).toBe(83);
    expect(supportedFromMask(0, 0xbe, 0x1f, 0xa8, 0x13)).toContain(0x0c);
  });
  it('assembles multi-frame ISO-TP', () => {
    const raw = '7E81014490201534341\r7E82131313131313131\r7E82231313131313131\r';
    const [r] = assemble(raw);
    expect(r.header).toBe('7E8');
    expect(r.bytes.length).toBe(0x14);
    expect(r.bytes.slice(0, 3)).toEqual([0x49, 0x02, 0x01]);
  });
});

describe('simulated car end to end', () => {
  async function connect() {
    const car = createSimCar();
    const elm = new Elm(createSimTransport(car, { latency: 1 }));
    const p = await elm.probe();
    expect(p.kind).toBe('elm');
    await elm.init();
    return { elm, car, v: new Vehicle(elm) };
  }

  it('reads VIN, PIDs, DTCs, modules, and clears', async () => {
    const { v } = await connect();
    expect(v.isCan).toBe(true);
    expect(await v.vin()).toBe('SCANENG0DEMO00001');
    const sup = await v.supportedPids();
    expect(sup).toContain(0x0c);
    expect(sup).toContain(0x42);
    const rpm = await v.pid(0x0c);
    expect(rpm).toBeGreaterThan(500);
    const mon = await v.monitors();
    expect(mon.mil).toBe(true);
    expect(mon.dtcCount).toBe(2);
    const d = await v.dtcs();
    expect(d.stored.map((x) => x.code)).toEqual(['P0420', 'P0171']);
    expect(d.pending.map((x) => x.code)).toEqual(['P0300']);
    expect(d.permanent.map((x) => x.code)).toEqual(['P0420']);
    const ff = await v.freezeFrame();
    expect(ff.trigger).toBe('P0420');
    const mods = await v.scanModules(MODULES);
    const ids = mods.map((m) => m.id);
    expect(ids).toEqual(expect.arrayContaining([0x7e0, 0x760, 0x726, 0x720]));
    expect(mods.find((m) => m.id === 0x760).dtcs[0].code).toBe('C0035');
    expect(await v.clearModule(0x760)).toBe(true);
    expect((await v.module(0x760)).dtcs).toEqual([]);
    expect(await v.clearObd()).toBe(true);
    expect((await v.dtcs()).stored).toEqual([]);
  }, 20000);
});
