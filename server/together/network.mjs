import { networkInterfaces } from 'node:os';

/** Home and school networks first; virtual machines, containers and private tunnels are not where the phones are. */
export function reachable(all = networkInterfaces()) {
  const rows = Object.entries(all).filter(([name]) => !/^(?:lo|docker|br-|veth|virbr|vmnet|vboxnet|tun|tap|wg|tailscale|zt)/.test(name)).flatMap(([name, list]) => list.filter(a => a.family === 'IPv4' && !a.internal).map(a => ({ name, address: a.address })));
  const rank = ({ name, address }) => (/^(?:wl|wifi|wi-fi|ap)/i.test(name) ? 0 : 2) + (/^(?:192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(address) ? 0 : 1);
  return rows.filter(({ address }) => !address.startsWith('169.254.')).sort((a, b) => rank(a) - rank(b)).map(row => row.address);
}
