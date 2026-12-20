# Behind the Smile

Registered as `AnimationId.BehindTheSmile` (`behind-the-smile`) and selected in
`src/constants.ts`. The other animation implementations are unchanged.

Run `npm run dev` and open the local URL. Press **D** to show or hide the player. `/study.html` shows the neutral surface for inspection during development. **Eye study** holds the assembled opening
at 4.9 seconds. Toggle it off, then press Play to resume the story. Space toggles
playback; the timeline supports seeking, including backwards into earlier scenes.

## Creative controls

`ENGINE_CONSTANTS.behindTheSmile` exposes `config.ts`: particle counts, point size,
bloom, assembly/morph durations, blink times, gestures, smile formation, tear
growth/release/fall, camera motion, music offset and scene boundaries. Cues are relative to the recording offset. The bundled track starts at 0:43.3, just before the first vocal.

Set `playbackSpeed` in `config.ts` for the entire story and `handsAndLipsSpeed`
for an additional multiplier during scenes 2 and 3. For example, 0.9 and 0.8
play the eyes at 0.9× and the middle at 0.72×. Set both to 1 for normal speed.
The timeline displays recording time, so slower playback extends viewing time.

The preview uses 30.7 seconds of music: eyes → reaching hands → hesitant lips with peripheral
hands → the original eye target with tears → black. The final scene reads the
same position, normal, color and strand buffers as the opening; no second face is
generated. The visual remains a procedural interpretation and is not a claim of
photorealistic fidelity to the supplied moodboard.

## Recording and clock

The supplied male recording plays automatically when allowed. If playback is blocked, select **Play with sound**. **Load recording** uses a local file from its beginning without uploading it. The recording clock minus its offset drives every
scene, blink, gesture, camera move and tear. Pause, seeking and buffering preserve
that relationship. Without a recording the preview uses an absolute monotonic
clock, independent of frame rate. The recording must contain the configured
story duration after the offset to play the entire sequence.

## Rendering

- Only `THREE.Points` render anatomy, hair, dust and tears; there are no visible
  solid meshes, image textures, fonts, model loads or binary assets.
- Parametric surfaces supply positions and finite-difference normals. Individual
  Catmull-Rom strands supply hair, eyebrows and lashes. Deterministic seeds make
  anatomy and timeline seeking reproducible.
- Morph targets, curl-field trajectories, blinking, hand gestures, lip
  deformation and tear dynamics run in GLSL. No per-frame CPU particle loop.
- Normal blending, depth testing/writes and restrained bloom preserve surface
  shading. A small subset of wet points and moving glints exceed the bloom
  threshold.
- EngineHost supplies camera, renderer, composer and adaptive resolution.
  Sustained low FPS also reduces anatomy from 320k to 220k to 120k points; each
  prefix retains all feature classes. The performance target is 120 FPS where
  hardware/display permit, not a measured guarantee. Touch devices start at 220k.
- `dispose()` stops audio, revokes local URLs, removes listeners, disconnects
  resize observation and releases point buffers, materials, post passes and host.

`npm run build` performs TypeScript and production bundling. Visual verification
should include the eye checkpoint, hands at 9s, lips at 14s, tears at 22s, a blink,
an intermediate morph and 9:16 layout. Check the browser console for shader errors.


