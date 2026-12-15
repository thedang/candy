import type { InputAction, PlayerId } from '../types';
import { InputManager } from './InputManager';

const KEY_BINDINGS: Record<string, { playerId: PlayerId; action: InputAction }> = {
  KeyA: { playerId: 1, action: 'MOVE_LEFT' },
  KeyD: { playerId: 1, action: 'MOVE_RIGHT' },
  KeyW: { playerId: 1, action: 'JUMP' },
  KeyS: { playerId: 1, action: 'DUCK' },
  ArrowLeft: { playerId: 2, action: 'MOVE_LEFT' },
  ArrowRight: { playerId: 2, action: 'MOVE_RIGHT' },
  ArrowUp: { playerId: 2, action: 'JUMP' },
  ArrowDown: { playerId: 2, action: 'DUCK' },
};

export class KeyboardInput {
  private readonly inputManager: InputManager;
  private readonly target: EventTarget;
  private attached = false;

  constructor(inputManager: InputManager, target: EventTarget = window) {
    this.inputManager = inputManager;
    this.target = target;
  }

  private readonly onKeyDown = (event: Event): void => {
    const keyEvent = event as KeyboardEvent;
    if (keyEvent.repeat) return;

    const binding = KEY_BINDINGS[keyEvent.code];
    if (!binding) return;

    if (keyEvent.code.startsWith('Arrow') && typeof keyEvent.preventDefault === 'function') {
      keyEvent.preventDefault();
    }
    this.inputManager.emit(binding.playerId, binding.action);
  };

  attach(): void {
    if (this.attached) return;
    this.target.addEventListener('keydown', this.onKeyDown);
    this.attached = true;
  }

  detach(): void {
    if (!this.attached) return;
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.attached = false;
  }
}
