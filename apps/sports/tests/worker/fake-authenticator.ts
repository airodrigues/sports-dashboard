/**
 * Synthetic platform authenticator for tests: a WebCrypto P-256 key that answers WebAuthn
 * ceremonies the way a phone would (attestation "none", user verified). No real key material.
 */
import { b64url, fromB64url } from '../../src/worker/auth/password';

const enc = new TextEncoder();

/** Just enough CBOR for attestation objects and COSE keys. */
function cbor(v: unknown): number[] {
  const head = (major: number, n: number): number[] => {
    if (n < 24) return [(major << 5) | n];
    if (n < 256) return [(major << 5) | 24, n];
    return [(major << 5) | 25, n >> 8, n & 255];
  };
  if (typeof v === 'number') return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (typeof v === 'string') {
    const b = enc.encode(v);
    return [...head(3, b.length), ...b];
  }
  if (v instanceof Uint8Array) return [...head(2, v.length), ...v];
  if (v instanceof Map) return [...head(5, v.size), ...[...v].flatMap(([k, x]) => [...cbor(k), ...cbor(x)])];
  throw new Error('cbor: unsupported');
}

const sha256 = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', b as Uint8Array<ArrayBuffer>));
const concat = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((p) => [...p]));

/** WebCrypto signs ECDSA as raw r‖s; WebAuthn carries ASN.1 DER. */
function derSignature(raw: Uint8Array): Uint8Array {
  const int = (b: Uint8Array) => {
    let i = 0;
    while (i < b.length - 1 && b[i] === 0) i++;
    const t = b.slice(i);
    const v = t[0]! & 0x80 ? concat(new Uint8Array([0]), t) : t;
    return concat(new Uint8Array([0x02, v.length]), v);
  };
  const body = concat(int(raw.slice(0, 32)), int(raw.slice(32)));
  return concat(new Uint8Array([0x30, body.length]), body);
}

export type Ceremony = { challenge: string; origin: string; rpId: string };

export async function createAuthenticator() {
  const keys = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const credId = crypto.getRandomValues(new Uint8Array(16));
  const id = b64url(credId);
  let counter = 0;

  const authData = async (rpId: string, attested?: Uint8Array) => {
    const flags = 0x01 | 0x04 | (attested ? 0x40 : 0); // UP | UV | AT
    const count = new Uint8Array([counter >>> 24, (counter >>> 16) & 255, (counter >>> 8) & 255, counter & 255]);
    return concat(await sha256(enc.encode(rpId)), new Uint8Array([flags]), count, attested ?? new Uint8Array());
  };

  return {
    id,
    /** RegistrationResponseJSON for navigator.credentials.create(). */
    async register({ challenge, origin, rpId }: Ceremony) {
      const jwk = (await crypto.subtle.exportKey('jwk', keys.publicKey)) as JsonWebKey;
      const cose = new Map<number, unknown>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, fromB64url(jwk.x!)],
        [-3, fromB64url(jwk.y!)],
      ]);
      const attested = concat(new Uint8Array(16), new Uint8Array([0, credId.length]), credId, Uint8Array.from(cbor(cose)));
      const attestationObject = Uint8Array.from(
        cbor(
          new Map<string, unknown>([
            ['fmt', 'none'],
            ['attStmt', new Map()],
            ['authData', await authData(rpId, attested)],
          ]),
        ),
      );
      const clientDataJSON = enc.encode(JSON.stringify({ type: 'webauthn.create', challenge, origin, crossOrigin: false }));
      return {
        id,
        rawId: id,
        type: 'public-key' as const,
        response: { clientDataJSON: b64url(clientDataJSON), attestationObject: b64url(attestationObject), transports: ['internal' as const] },
        clientExtensionResults: {},
        authenticatorAttachment: 'platform' as const,
      };
    },
    /** AuthenticationResponseJSON for navigator.credentials.get(). */
    async login({ challenge, origin, rpId }: Ceremony) {
      counter++;
      const data = await authData(rpId);
      const clientDataJSON = enc.encode(JSON.stringify({ type: 'webauthn.get', challenge, origin, crossOrigin: false }));
      const signed = concat(data, await sha256(clientDataJSON));
      const raw = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, signed as Uint8Array<ArrayBuffer>));
      return {
        id,
        rawId: id,
        type: 'public-key' as const,
        response: {
          clientDataJSON: b64url(clientDataJSON),
          authenticatorData: b64url(data),
          signature: b64url(derSignature(raw)),
          userHandle: b64url(enc.encode('sports')),
        },
        clientExtensionResults: {},
        authenticatorAttachment: 'platform' as const,
      };
    },
  };
}
