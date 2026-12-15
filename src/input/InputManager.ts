import type { InputAction, InputEvent, PlayerId } from '../types';

export type InputListener = (event: InputEvent) => void;

export class InputManager {
  private readonly listeners = new Set<InputListener>();

  on(listener: InputListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(playerId: PlayerId, action: InputAction): void {
    const event: InputEvent = { playerId, action };
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
