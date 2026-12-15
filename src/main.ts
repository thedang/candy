import './ui/styles.css';
import { InputManager } from './input/InputManager';
import { KeyboardInput } from './input/KeyboardInput';
import { PoseInput } from './input/PoseInput';
import { SceneManager } from './core/SceneManager';
import { CandyTrack } from './core/Track';
import { loadSettings, saveSettings, type PersistedSettings } from './core/Difficulty';
import { GameEngine } from './core/GameEngine';
import { PlayerMesh } from './entities/PlayerMesh';
import { TrackEntityManager } from './entities/TrackEntities';
import { SoundManager } from './audio/SoundManager';
import { HudManager } from './ui/HudManager';
import { SettingsPanel } from './ui/SettingsPanel';

function bootstrap(): void {
  const canvasRoot = document.getElementById('canvas-root');
  const hudRoot = document.getElementById('hud-root');
  if (!canvasRoot || !hudRoot) {
    throw new Error('Missing #canvas-root or #hud-root in index.html');
  }

  const settings: PersistedSettings = loadSettings();
  const sound = new SoundManager(settings.muted);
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
  poseInput.tracker.setSensitivity(settings.sensitivity);

  let lastCountdownTick = 0;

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
    onCandy: () => sound.playCandy(),
    onJump: () => sound.playJump(),
    onDuck: () => sound.playDuck(),
    onHit: () => sound.playHit(),
    onPlayerFinish: (playerId) => {
      sceneManager.spawnConfetti(playerId === 1 ? -5.5 : 5.5);
      sound.playVictory();
    },
    onStateChange: (nextState) => {
      if (poseInput.isRunning) {
        poseInput.setCalibrating(nextState === 'CALIBRATING');
      }
      if (nextState === 'PLAYING') {
        sound.startBgm();
      } else {
        sound.stopBgm();
      }
    },
  });

  // Restore saved settings
  engine.setDifficulty(settings.difficulty);
  engine.setPlayerMode(settings.playerMode);
  engine.setMaxHearts(settings.maxHearts);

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
      sound.unlock();
      poseInput.disable();
      applyPlayerModeScene();
      engine.startMatch();
    },
    onStartCamera: async () => {
      sound.unlock();
      applyPlayerModeScene();
      const res = await poseInput.enable();
      if (!res.ok) {
        hud.setCameraError(res.error ?? 'Không mở được Camera.');
        return;
      }
      poseInput.setCalibrating(true);
      lastCountdownTick = 4;
      engine.startCalibrationCountdown(3);
    },
    onStartSimulator: () => {
      sound.unlock();
      applyPlayerModeScene();
      poseInput.enableSimulator();
      poseInput.setCalibrating(true);
      lastCountdownTick = 4;
      engine.startCalibrationCountdown(3);
    },
    onReplay: () => {
      sound.unlock();
      applyPlayerModeScene();
      if (poseInput.isRunning) {
        poseInput.setCalibrating(true);
        lastCountdownTick = 4;
        engine.startCalibrationCountdown(3);
      } else {
        engine.startMatch();
      }
    },
    onBackToMenu: () => {
      poseInput.disable();
      sound.stopBgm();
      engine.state = 'MENU';
      entities1.reset();
      entities2.reset();
      engine.p1.reset(engine.getMaxHearts());
      engine.p2.reset(engine.getMaxHearts());
      applyPlayerModeScene();
      hud.render(engine.getSnapshot());
    },
    onSelectDifficulty: (diff) => {
      settings.difficulty = diff;
      saveSettings(settings);
      engine.setDifficulty(diff);
      hud.render(engine.getSnapshot());
    },
    onSelectPlayerMode: (mode) => {
      settings.playerMode = mode;
      saveSettings(settings);
      engine.setPlayerMode(mode);
      applyPlayerModeScene();
      hud.render(engine.getSnapshot());
    },
    onChangeMaxHearts: (hearts) => {
      engine.setMaxHearts(hearts);
      settings.maxHearts = engine.getMaxHearts();
      saveSettings(settings);
      hud.render(engine.getSnapshot());
    },
  });

  new SettingsPanel(hudRoot, settings, {
    onToggleMute: (muted) => {
      settings.muted = muted;
      saveSettings(settings);
      sound.setMuted(muted);
      if (!muted && engine.state === 'PLAYING') {
        sound.startBgm();
      }
    },
    onSensitivityChange: (sensitivity) => {
      settings.sensitivity = sensitivity;
      saveSettings(settings);
      poseInput.tracker.setSensitivity(sensitivity);
    },
    onRecalibrate: () => {
      if (!poseInput.isRunning) return;
      sound.unlock();
      poseInput.setCalibrating(true);
      lastCountdownTick = 4;
      engine.startCalibrationCountdown(3);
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

    if (snapshot.state === 'CALIBRATING') {
      const sec = Math.max(1, Math.ceil(snapshot.countdownSeconds));
      if (sec !== lastCountdownTick) {
        lastCountdownTick = sec;
        sound.playTick();
      }
    }

    if (snapshot.state === 'PLAYING') {
      const deltas = engine.getLastScrollDeltas();
      track1.update(deltas.p1);
      track2.update(deltas.p2);
      entities1.update(engine.p1.distance, dt);
      entities2.update(engine.p2.distance, dt);
    } else if (snapshot.state === 'MENU') {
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
