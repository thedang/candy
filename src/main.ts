import './ui/styles.css';
import { InputManager } from './input/InputManager';
import { KeyboardInput } from './input/KeyboardInput';
import { PoseInput } from './input/PoseInput';
import { SceneManager } from './core/SceneManager';
import { CandyTrack } from './core/Track';
import { GameEngine } from './core/GameEngine';
import { PlayerMesh } from './entities/PlayerMesh';
import { TrackEntityManager } from './entities/TrackEntities';
import { HudManager } from './ui/HudManager';

function bootstrap(): void {
  const canvasRoot = document.getElementById('canvas-root');
  const hudRoot = document.getElementById('hud-root');
  if (!canvasRoot || !hudRoot) {
    throw new Error('Missing #canvas-root or #hud-root in index.html');
  }

  const sceneManager = new SceneManager(canvasRoot);

  // Two independent parallel 3-lane candy tracks
  const track1 = new CandyTrack(1, -5.5);
  const track2 = new CandyTrack(2, 5.5);
  sceneManager.scene.add(track1.group, track2.group);

  // Two low-poly runners
  const mesh1 = new PlayerMesh(1);
  const mesh2 = new PlayerMesh(2);
  sceneManager.scene.add(mesh1.group, mesh2.group);

  // Pooled obstacles, candies & finish castle per track
  const entities1 = new TrackEntityManager(sceneManager.scene, -5.5);
  const entities2 = new TrackEntityManager(sceneManager.scene, 5.5);

  const inputManager = new InputManager();
  const keyboardInput = new KeyboardInput(inputManager, window);
  keyboardInput.attach();
  const poseInput = new PoseInput(inputManager, hudRoot);

  const engine = new GameEngine(inputManager, {
    onSpawn: (playerId, desc, playerDistance) => {
      if (playerId === 1) entities1.spawn(desc, playerDistance);
      else entities2.spawn(desc, playerDistance);
    },
    onDespawn: (playerId, id) => {
      if (playerId === 1) entities1.deactivate(id);
      else entities2.deactivate(id);
    },
    onResetEntities: () => {
      entities1.reset();
      entities2.reset();
    },
    onPlayerFinish: (playerId) => {
      sceneManager.spawnConfetti(playerId === 1 ? -5.5 : 5.5);
    },
    onStateChange: (nextState) => {
      if (poseInput.isRunning) {
        poseInput.setCalibrating(nextState === 'CALIBRATING');
      }
    },
  });

  function applyPlayerModeScene(): void {
    const isSolo = engine.getPlayerMode() === 1;
    poseInput.tracker.setPlayerMode(engine.getPlayerMode());
    track2.group.visible = !isSolo;
    mesh2.group.visible = !isSolo;
    if (isSolo) {
      entities2.reset();
      sceneManager.setCameraFocus(-5.5, 5.4);
    } else {
      sceneManager.setCameraFocus(0, 9.6);
    }
  }

  const hud = new HudManager(hudRoot, {
    onStartKeyboard: () => {
      poseInput.disable();
      applyPlayerModeScene();
      engine.startMatch();
    },
    onStartCamera: async () => {
      applyPlayerModeScene();
      const res = await poseInput.enable();
      if (!res.ok) {
        hud.setCameraError(res.error ?? 'Không mở được Camera.');
        return;
      }
      poseInput.setCalibrating(true);
      engine.startCalibrationCountdown(3);
    },
    onStartSimulator: () => {
      applyPlayerModeScene();
      poseInput.enableSimulator();
      poseInput.setCalibrating(true);
      engine.startCalibrationCountdown(3);
    },
    onReplay: () => {
      applyPlayerModeScene();
      if (poseInput.isRunning) {
        poseInput.setCalibrating(true);
        engine.startCalibrationCountdown(3);
      } else {
        engine.startMatch();
      }
    },
    onBackToMenu: () => {
      poseInput.disable();
      engine.state = 'MENU';
      entities1.reset();
      entities2.reset();
      engine.p1.reset(engine.getMaxHearts());
      engine.p2.reset(engine.getMaxHearts());
      applyPlayerModeScene();
      hud.render(engine.getSnapshot());
    },
    onSelectDifficulty: (diff) => {
      engine.setDifficulty(diff);
      hud.render(engine.getSnapshot());
    },
    onSelectPlayerMode: (mode) => {
      engine.setPlayerMode(mode);
      applyPlayerModeScene();
      hud.render(engine.getSnapshot());
    },
    onChangeMaxHearts: (hearts) => {
      engine.setMaxHearts(hearts);
      hud.render(engine.getSnapshot());
    },
  });

  applyPlayerModeScene();

  // Initial pose & HUD render on Menu screen
  mesh1.sync(engine.p1, 0);
  mesh2.sync(engine.p2, 0);
  hud.render(engine.getSnapshot());

  let lastTime = performance.now();
  let elapsed = 0;

  function frame(now: number): void {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += dt;

    poseInput.processVideoFrame(now);
    const snapshot = engine.step(dt);

    if (snapshot.state === 'PLAYING') {
      const deltas = engine.getLastScrollDeltas();
      track1.update(deltas.p1);
      track2.update(deltas.p2);
      entities1.update(engine.p1.distance, dt);
      entities2.update(engine.p2.distance, dt);
    } else if (snapshot.state === 'MENU') {
      // Gentle idle road showcase behind the Start modal
      track1.update(dt * 4);
      track2.update(dt * 4);
    }

    mesh1.sync(engine.p1, elapsed);
    mesh2.sync(engine.p2, elapsed);
    sceneManager.updateEffects(dt);
    sceneManager.render();
    hud.render(snapshot);

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

bootstrap();
