// Algunos .gov.co no envían el certificado intermedio y la conexión segura
// falla. Como hacen los navegadores, se pide al emisor que indica el propio
// certificado. La verificación sigue activa: si la cadena no termina en una
// autoridad raíz reconocida, o el nombre no coincide, la conexión se rechaza.
import https from 'node:https';
import tls from 'node:tls';
import { X509Certificate } from 'node:crypto';

const intermedios = new Map();
const raices = tls.rootCertificates.map((c) => new X509Certificate(c));

function certificadoDe(host) {
  return new Promise((ok, no) => {
    // Solo se lee el certificado: no se envía ni se acepta ningún dato.
    const s = tls.connect({ host, port: 443, servername: host, rejectUnauthorized: false, timeout: 10000 }, () => {
      const { raw } = s.getPeerCertificate();
      s.destroy();
      ok(new X509Certificate(raw));
    });
    s.on('timeout', () => s.destroy(new Error('timeout')));
    s.on('error', no);
  });
}

async function emisorDe(cert) {
  const url = cert.infoAccess?.match(/CA Issuers - URI:(http:\/\/\S+)/)?.[1];
  if (!url) return null;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
  const ca = new X509Certificate(Buffer.from(await res.arrayBuffer()));
  if (!ca.ca || !cert.checkIssued(ca) || !cert.verify(ca.publicKey)) throw new Error('El emisor no corresponde al certificado');
  return ca;
}

async function intermedioDe(host) {
  const lista = [];
  let cert = await certificadoDe(host);
  // Como mucho tres niveles; se para al llegar a uno firmado por una raíz conocida.
  while (lista.length < 3 && !raices.some((r) => cert.checkIssued(r) && cert.verify(r.publicKey))) {
    cert = await emisorDe(cert);
    if (!cert) break;
    lista.push(cert.toString());
  }
  return lista;
}

export async function pedirCompletandoCadena(url, { headers, timeout }, saltos = 0) {
  const { hostname, protocol } = new URL(url);
  if (protocol !== 'https:') throw new Error('Redirección a una página sin cifrar');
  if (!intermedios.has(hostname)) intermedios.set(hostname, intermedioDe(hostname));
  const ca = [...tls.rootCertificates, ...(await intermedios.get(hostname))];
  return new Promise((ok, no) => {
    const req = https.get(url, { ca, headers, signal: AbortSignal.timeout(timeout) }, (res) => {
      const destino = res.headers.location;
      if (res.statusCode >= 300 && res.statusCode < 400 && destino && saltos < 5) {
        res.resume();
        return ok(pedirCompletandoCadena(new URL(destino, url).href, { headers, timeout }, saltos + 1));
      }
      const partes = [];
      res.on('data', (d) => partes.push(d));
      res.on('error', no);
      res.on('end', () =>
        res.statusCode === 200
          ? ok({ text: Buffer.concat(partes).toString('utf8'), url, contentType: res.headers['content-type'] || '' })
          : no(new Error(`HTTP ${res.statusCode} en ${url}`))
      );
    });
    req.on('error', no);
  });
}
