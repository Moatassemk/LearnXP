import { describe, expect, it, vi } from 'vitest';
import { broadcast, presenceCount, subscribe } from '../src/lib/chat.js';

const response = () => {
  const listeners = [];
  return {
    write: vi.fn(),
    on: vi.fn((event, handler) => { if (event === 'close') listeners.push(handler); }),
    close() { listeners.forEach(handler => handler()); },
  };
};

describe('chat hub', () => {
  it('tracks one presence per account across tabs and fans out messages', () => {
    const firstTab = response();
    const secondTab = response();
    subscribe('hub-presence-room', firstTab, { _id: 'learner-1', name: 'Sam' });
    subscribe('hub-presence-room', secondTab, { _id: 'learner-1', name: 'Sam' });
    expect(presenceCount('hub-presence-room')).toBe(1);

    broadcast('hub-presence-room', 'message', { body: 'hello' });
    expect(firstTab.write).toHaveBeenCalledWith(expect.stringContaining('"body":"hello"'));
    expect(secondTab.write).toHaveBeenCalledWith(expect.stringContaining('"body":"hello"'));

    firstTab.close();
    expect(presenceCount('hub-presence-room')).toBe(1);
    secondTab.close();
    expect(presenceCount('hub-presence-room')).toBe(0);
  });
});
