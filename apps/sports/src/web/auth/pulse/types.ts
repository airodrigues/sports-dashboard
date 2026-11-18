/** What the login form can ask the background scene to do. */
export interface PulseController {
  /** A key was typed: send a light ripple through the particles. */
  keystroke(): void;
  /** Wrong password: red flash and shake. */
  reject(): void;
  /** Correct password: burst outwards; resolves when the exit animation is done. */
  enter(): Promise<void>;
}
