import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Chat } from './Chat.jsx';
import { fakeState, signInFake } from '../test/fakeApi.js';

class FakeEventSource {
  static instances = [];

  constructor(url) {
    this.url = url;
    this.listeners = {};
    FakeEventSource.instances.push(this);
  }

  addEventListener(type, handler) {
    this.listeners[type] = [...(this.listeners[type] || []), handler];
  }

  emit(type, data) {
    for (const handler of this.listeners[type] || []) handler({ data: JSON.stringify(data) });
  }

  close() { this.closed = true; }
}

let originalEventSource;

beforeEach(() => {
  originalEventSource = globalThis.EventSource;
  FakeEventSource.instances = [];
  globalThis.EventSource = FakeEventSource;
});

afterEach(() => {
  if (originalEventSource) globalThis.EventSource = originalEventSource;
  else delete globalThis.EventSource;
});

describe('Chat', () => {
  it('loads a room, receives a live message, updates presence and sends a reply', async () => {
    const user = signInFake({ id: 'learner@example.com', name: 'Sam Learner', role: 'learner' });
    fakeState.chatMessages.push({
      id: 'chat-existing', room: 'community', body: 'Welcome to the study room.',
      author: { id: 'other@example.com', name: 'Other Learner' }, createdAt: new Date().toISOString(),
    });

    render(<Chat user={user}/>);
    expect(await screen.findByText('Welcome to the study room.')).toBeTruthy();
    const source = FakeEventSource.instances[0];
    expect(source.url).toBe('/api/chat/community/stream');

    act(() => {
      source.emit('ready', { room: 'community', presence: 3 });
      source.emit('message', {
        id: 'chat-live', room: 'community', body: 'A live hint just arrived.',
        author: { id: 'other@example.com', name: 'Other Learner' }, createdAt: new Date().toISOString(),
      });
    });
    expect(await screen.findByText('A live hint just arrived.')).toBeTruthy();
    expect(screen.getByText('3 online')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Chat message'), { target: { value: 'Thanks, that helps.' } });
    fireEvent.click(screen.getByRole('button', { name: /Send/ }));
    expect(await screen.findByText('Thanks, that helps.')).toBeTruthy();
    expect(fakeState.chatMessages.some(message => message.body === 'Thanks, that helps.')).toBe(true);
  });

  it('switches to a published course room and reconnects its stream', async () => {
    const user = signInFake({ id: 'learner@example.com', name: 'Sam Learner', role: 'learner' });
    fakeState.courses.push({
      id: 'course-chat', title: 'Chat Course', status: 'published', instructor: { id: 'teacher@example.com', name: 'Teacher' },
    });

    render(<Chat user={user} courses={fakeState.courses}/>);
    fireEvent.click(screen.getByRole('button', { name: /Chat Course/ }));

    expect(await screen.findByPlaceholderText('Message Chat Course…')).toBeTruthy();
    expect(await screen.findByText('No messages yet. Say hello.')).toBeTruthy();
    expect(FakeEventSource.instances.at(-1).url).toBe('/api/chat/course-chat/stream');
    expect(FakeEventSource.instances[0].closed).toBe(true);
  });
});
