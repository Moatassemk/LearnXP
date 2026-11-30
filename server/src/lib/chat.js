// Single-process SSE hub. Messages are persisted in MongoDB; this only fans them out to connected tabs.
const rooms = new Map();

const room = (id) => {
  if (!rooms.has(id)) rooms.set(id, { clients: new Set(), presence: new Map() });
  return rooms.get(id);
};

export function subscribe(roomId, res, user, onClose) {
  const state = room(roomId);
  const client = { res, user };
  const userId = String(user._id);
  state.clients.add(client);
  const entry = state.presence.get(userId) || { id: userId, name: user.name, clients: new Set() };
  entry.clients.add(client);
  state.presence.set(userId, entry);
  const write = (event, data) => { try { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); } catch { /* disconnected */ } };
  write('ready', { room: roomId, presence: state.presence.size });
  broadcast(roomId, 'presence', { count: state.presence.size });
  const heartbeat = setInterval(() => { try { res.write(': ping\n\n'); } catch { /* disconnected */ } }, 25000);
  const close = () => {
    clearInterval(heartbeat);
    state.clients.delete(client);
    const current = state.presence.get(userId);
    current?.clients.delete(client);
    if (current && current.clients.size === 0) state.presence.delete(userId);
    broadcast(roomId, 'presence', { count: state.presence.size });
    onClose?.();
  };
  res.on('close', close);
  return close;
}

export function broadcast(roomId, event, data) {
  const state = rooms.get(roomId);
  if (!state) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of state.clients) {
    try { client.res.write(payload); } catch { state.clients.delete(client); }
  }
}

export const presenceCount = (roomId) => rooms.get(roomId)?.presence.size || 0;
