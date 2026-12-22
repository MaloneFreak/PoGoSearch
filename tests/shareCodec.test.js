import { describe, expect, it } from 'vitest';
import jsQR from 'jsqr';
import { encode } from 'uqr';
import pokedex from '../src/data/pokedex.json' with { type: 'json' };
import { PRESETS } from '../src/data/presets.js';
import { SUPPORTED_LANGS } from '../src/data/keywords.js';
import { buildTradeWishlistQuery } from '../src/core/csvParser.js';
import { parseSearchString, sanitizeState, serializeQuery } from '../src/core/queryEngine.js';
import { decodeShareHash, encodeShare } from '../src/core/shareCodec.js';

const roundTrip = (state) => decodeShareHash(`#s=${encodeShare(state, pokedex)}`, pokedex)?.state;
const legacyHash = (state) => `#q=${Buffer.from(JSON.stringify(state)).toString('base64url')}`;

describe('share links', () => {
  it('opens every preset exactly as it was shared, in every game language', () => {
    for (const { id, mode, clauses } of PRESETS) {
      const back = roundTrip({ mode, clauses });
      expect(back.mode, id).toBe(mode);
      for (const lang of SUPPORTED_LANGS) {
        expect(serializeQuery(back, lang, pokedex)).toBe(serializeQuery({ mode, clauses }, lang, pokedex));
      }
    }
  });

  it('keeps names, tags, moves and text with special characters', () => {
    const text = "+Farfetch'd,Mr. Mime&#troca feita,!#PvP&@1água,@frustration&!@3move&cp100-1500&!4attack&-3";
    const { state } = parseSearchString(text, 'auto', pokedex);
    expect(roundTrip(state)).toEqual(sanitizeState(state));
  });

  it('stays short with a list of half the Pokédex', () => {
    const ownedDexIds = pokedex.filter((sp) => (sp.id * 7919) % 100 < 50).map((sp) => sp.id);
    const query = buildTradeWishlistQuery({ ownedDexIds, shinyDexIds: [] }, pokedex);
    const encoded = encodeShare(query, pokedex);
    expect(legacyHash(query).length).toBeGreaterThan(8000);
    expect(encoded.length).toBeLessThan(250);
    expect(roundTrip(query)).toEqual(sanitizeState(query));
  });

  it('still opens links made by older versions', () => {
    const state = {
      mode: 'storage',
      clauses: [{ terms: [{ kind: 'species', value: 'Pikachu', family: true }] }, { terms: [{ kind: 'keyword', key: 'shiny' }] }],
    };
    expect(serializeQuery(decodeShareHash(legacyHash(state), pokedex).state, 'en', pokedex)).toBe('+Pikachu&shiny');
  });

  it('reads the game language sent with a QR code', () => {
    const encoded = encodeShare(parseSearchString('shiny', 'en', pokedex).state, pokedex);
    expect(decodeShareHash(`#s=${encoded}&l=es419`, pokedex).lang).toBe('es419');
    expect(decodeShareHash(`#s=${encoded}`, pokedex).lang).toBeNull();
  });

  it('refuses damaged links instead of opening a wrong search', () => {
    expect(encodeShare({ mode: 'storage', clauses: [] }, pokedex)).toBe('');
    for (const hash of ['', '#top', '#s=', '#s=%%%', '#s=AAAA', '#q=abc', '#q=bnVsbA']) {
      expect(decodeShareHash(hash, pokedex)).toBeNull();
    }
    const ids = { ownedDexIds: [1, 5, 9, 40, 200, 201, 420], shinyDexIds: [] };
    const encoded = encodeShare(buildTradeWishlistQuery(ids, pokedex), pokedex);
    expect(decodeShareHash(`#s=${encoded.slice(0, encoded.length - 4)}`, pokedex)).toBeNull();
  });
});

describe('QR code', () => {
  it('scans back to the same link', () => {
    const ownedDexIds = pokedex.filter((sp) => (sp.id * 7919) % 100 < 50).map((sp) => sp.id);
    const query = buildTradeWishlistQuery({ ownedDexIds, shinyDexIds: [] }, pokedex);
    const url = `https://example.github.io/PoGoSearch/#s=${encodeShare(query, pokedex)}&l=pt`;
    const { data, size } = encode(url, { ecc: 'L', border: 4 });
    const scale = 4;
    const width = size * scale;
    const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
    for (let y = 0; y < width; y++) {
      for (let x = 0; x < width; x++) {
        if (data[Math.floor(y / scale)][Math.floor(x / scale)]) pixels.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
      }
    }
    expect(jsQR(pixels, width, width)?.data).toBe(url);
  });
});
