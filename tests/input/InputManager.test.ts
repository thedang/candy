import { describe, expect, it, vi } from 'vitest';
import { InputManager } from '../../src/input/InputManager';
import { KeyboardInput } from '../../src/input/KeyboardInput';

describe('InputManager & KeyboardInput', () => {
  it('maps WASD to Player 1 and Arrow keys to Player 2 via event.code', () => {
    const bus = new InputManager();
    const events: Array<{ playerId: number; action: string }> = [];
    bus.on((e) => events.push(e));

    const target = new EventTarget();
    const kb = new KeyboardInput(bus, target);
    kb.attach();

    for (const code of ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
      const ev = Object.assign(new Event('keydown', { cancelable: true }), { code, repeat: false });
      target.dispatchEvent(ev);
    }

    expect(events).toEqual([
      { playerId: 1, action: 'MOVE_LEFT' },
      { playerId: 1, action: 'MOVE_RIGHT' },
      { playerId: 1, action: 'JUMP' },
      { playerId: 1, action: 'DUCK' },
      { playerId: 2, action: 'MOVE_LEFT' },
      { playerId: 2, action: 'MOVE_RIGHT' },
      { playerId: 2, action: 'JUMP' },
      { playerId: 2, action: 'DUCK' },
    ]);
  });

  it('ignores repeated keydown events when key is held and stops emitting after detach()', () => {
    const bus = new InputManager();
    const spy = vi.fn();
    const unsub = bus.on(spy);
    const target = new EventTarget();
    const kb = new KeyboardInput(bus, target);
    kb.attach();

    target.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyA', repeat: true }));
    expect(spy).not.toHaveBeenCalled();

    kb.detach();
    target.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyA', repeat: false }));
    expect(spy).not.toHaveBeenCalled();
    unsub();
  });
});
