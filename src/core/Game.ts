import * as THREE from 'three';
import { knowledgeCardHtml } from '../features/water-quality/WaterQualityQuest';
import { openWaterPassport } from '../features/water-quality/WaterQualityPassport';
import { World } from '../world/World';
import { CollisionWorld } from '../physics/Collision';
import { worldHeight } from '../world/Terrain';
import { WaterSystem } from '../world/Water';
import { Input } from './Input';
import { GameState } from './GameState';
import { Progression } from './Progression';
import { InteractionSystem } from './Interactions';
import { bus } from './EventBus';
import { clamp, distToPolyline, isTouchDevice } from './math';
import { Inventory } from '../inventory/Inventory';
import { QuestManager } from '../quests/QuestManager';
import { NPCManager } from '../npc/NPCManager';
import { Aqua } from '../npc/Aqua';
import { loadCharacterManifest } from '../characters/Character';
import { PlayerController } from '../player/PlayerController';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera';
import { CollectibleSystem } from '../world/Collectibles';
import { Checkpoints } from '../world/Checkpoints';
import { ZoneManager } from '../zones/ZoneManager';
import type { ZoneContext } from '../zones/ZoneContext';
import { collectSample, wqTable } from '../zones/ZoneA';
import { WaterQualitySim } from '../simulation/WaterQualitySim';
import { AudioManager } from '../audio/AudioManager';
import { SaveManager } from '../save/SaveManager';
import { HUD, type HUDData } from '../ui/HUD';
import { DialogueBox } from '../ui/DialogueBox';
import { LoadingScreen, ZoneLoadingScreen } from '../ui/LoadingScreen';
import { MainMenu, openPauseMenu, openSettings, openHowToPlay } from '../ui/Menus';
import { openQuestPanel } from '../ui/QuestPanel';
import { openInventoryPanel } from '../ui/InventoryPanel';
import { openWorldAtlas, ZONE_UNLOCK_QUEST } from '../ui/WorldAtlas';
import { renderFog } from '../ui/AtlasArt';
import { Discovery } from '../world/Discovery';
import { WaypointSystem, type WaypointTarget } from '../world/Waypoint';
import { LANDMARKS } from '../world/config/landmarks';
import { openCompletionScreen } from '../ui/CompletionScreen';
import { analytics, randomId } from '../analytics/Analytics';
import { connectAnalytics } from '../analytics/gameHooks';
import { activeEvent, prizeOpen } from '../analytics/liveConfig';
import { playCinematic, cinematicOpen, skipCinematic, type CinematicId } from '../ui/Cinematic';
import { MobileControls } from '../ui/MobileControls';
import { openModal, anyModalOpen, closeTopModal } from '../ui/Modal';
import { el, uiRoot } from '../ui/dom';
import type { MapDynamic } from '../ui/MapRenderer';
import { openFlowPuzzle } from '../minigames/FlowPuzzle';
import { openPumpPanel } from '../minigames/PumpPanel';
import { openRawLab } from '../minigames/RawLab';
import { openJarTest } from '../minigames/JarTest';
import { openSedLab } from '../minigames/SedLab';
import { openFilterBuilder } from '../minigames/FilterBuilder';
import { openChlorineLab } from '../minigames/ChlorineLab';
import { openLabPhysical, openLabChemical, openLabMicro } from '../minigames/LabRooms';
import { openLabReport, openClearRelease, reportHtml } from '../minigames/LabReport';
import { openPipePuzzle, openLeakFix, openTapTest, openHomeCheck, openQuizSet, openPollutionLab, openAsk } from '../minigames/Distribution';
import type { MinigameId } from '../zones/ZoneContext';
import { RIVER_PATH } from '../config/worldLayout';
import { CHECKPOINTS } from '../world/config/checkpointLocations';
import { MAP_WORLD } from '../world/config/mapProjection';
import { FOG_CELL } from '../world/Discovery';
import { landmarkInfo, WILD_SITES } from '../world/config/wildAreas';
import { SPAWN } from '../world/config/spawnPoints';
import { zoneDef, legacyToWorld, worldToLegacy } from '../world/config/zoneDefinitions';
import { worldRiverDistance } from '../world/Terrain';
import { NPCS, AQUA } from '../config/npcs';
import { VILLAGER_QUESTIONS, type VillagerQuestion } from '../config/villagerQuestions';
import { ACHIEVEMENTS } from '../config/achievements';
import { ITEMS } from '../config/items';
import { QUESTS, PHASE_FINAL_QUESTS } from '../config/quests';
import { LEVELS } from '../config/levels';
import { WQ_PARAMS, PHASE2_SIM } from '../config/waterQuality';
import type { GameSettings } from '../config/settings';
import { getLanguage, joinTitle, mainTitle } from '../localization/runtime';
import { Wardrobe } from './Wardrobe';
import { openShop } from '../ui/ShopPanel';
import { CHEAPEST_PRICE } from '../config/shop';
import { openFinaleScreen } from '../ui/FinaleScreen';
import { openPrizeForm } from '../ui/PrizeForm';
import { requestGameFullscreen, fullscreenHint } from '../ui/Fullscreen';

type Mode = 'loading' | 'menu' | 'playing';
/** ฉากหลังเมนู: กล้องหมุนรอบหุบเขาแม่น้ำของ Zone A (พิกัดเดิม -55, -5) */
const MENU_FOCUS = (() => { const w = legacyToWorld(-55, -5); return new THREE.Vector3(w.x, 0, w.z); })();
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/** ตัวควบคุมเกมหลัก: เชื่อมทุกระบบเข้าด้วยกัน */
export class Game {
  mode: Mode = 'loading';
  settings: GameSettings = SaveManager.loadSettings();
  world!: World;
  input!: Input;
  col = new CollisionWorld(worldHeight);
  water = new WaterSystem();
  state = new GameState();
  prog = new Progression(this.state);
  inv = new Inventory(this.state);
  wardrobe = new Wardrobe(this.state, this.prog);
  quests = new QuestManager(this.state, this.prog, this.inv);
  inter = new InteractionSystem();
  audio = new AudioManager();
  wq = new WaterQualitySim(this.state);
  npcs!: NPCManager;
  aqua!: Aqua;
  player!: PlayerController;
  cam!: ThirdPersonCamera;
  collectibles!: CollectibleSystem;
  checkpoints!: Checkpoints;
  zones!: ZoneManager;
  ctx!: ZoneContext;
  hud!: HUD;
  dialogue!: DialogueBox;
  menu!: MainMenu;
  mobile: MobileControls | null = null;
  private animators: ((dt: number, t: number) => void)[] = [];
  private clock = new THREE.Timer();
  private respawning = false;
  /** กำลังแสดงหน้าโหลดตอนข้ามโซน (หยุดการควบคุมชั่วคราว) */
  zoneLoading = false;
  private zoneLoader: ZoneLoadingScreen | null = null;
  private cineFocus = new THREE.Vector3();
  /** ฉากจบ: กล้องเคลื่อนตามเส้นทางของน้ำ ตั้งแต่แหล่งน้ำถึงชุมชน */
  private cine: { t: number; shots: { from: THREE.Vector3; to: THREE.Vector3; look: THREE.Vector3; dur: number; text: string }[]; cap: HTMLElement; skip: HTMLElement; done: () => void } | null = null;
  private fade = el('div', 'fade');
  private elapsed = 0;
  private menuAngle = 0;
  /** V3 Phase 4: ระบบค้นพบพื้นที่ (หมอก) และจุดหมายบนแผนที่ */
  discovery!: Discovery;
  waypoint!: WaypointSystem;
  private fogCanvas: (HTMLCanvasElement & { _v?: number }) | null = null;
  private fogKey = '';

  async start() {
    const touch = isTouchDevice() && matchMedia('(pointer: coarse)').matches;
    document.body.classList.toggle('touch', touch);
    this.settings.language = getLanguage();
    const loading = new LoadingScreen();
    loading.progress(0.05, 'กำลังโหลดฟอนต์ภาษาไทย...');
    try { await Promise.race([Promise.all(['500 32px Kanit', '700 32px Kanit'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]); } catch { /* ใช้ฟอนต์สำรอง */ }
    await nextFrame();

    const canvas = document.getElementById('game') as HTMLCanvasElement;
    this.world = new World(canvas, this.settings.graphics);
    this.world.scene.add(this.water.group);
    this.input = new Input(canvas);
    uiRoot().appendChild(this.fade);
    loading.progress(0.15, 'กำลังสร้างระบบเกม...');
    await nextFrame();

    const scene = this.world.scene;
    this.npcs = new NPCManager(scene, this.col, this.inter, this.quests);
    this.collectibles = new CollectibleSystem(scene, this.inter, this.state, this.inv);
    this.ctx = {
      scene, col: this.col, water: this.water, inter: this.inter, state: this.state, npcs: this.npcs, quests: this.quests,
      inv: this.inv, collectibles: this.collectibles, quality: this.settings.graphics, animators: this.animators,
      playerPos: () => this.player.pos,
      ui: {
        info: (title, html) => this.info(title, html),
        minigame: (id) => this.openMinigame(id),
        practice: (id) => this.openMinigame(id, true),
        aqua: (text) => this.aqua.say(text),
        toast: (text, kind) => this.hud.toast(text, kind),
        reward: (xp, coins, source) => {
          this.prog.addXP(xp); this.prog.addCoins(coins);
          this.audio.play('quest');
          this.hud.toast(`✨ +${xp} XP • 💧 +${coins} Water Drop Coins`, 'success');
          if (WILD_SITES.every((w) => this.state.flag(`wild_${w.id}`))) this.prog.unlock('secret_keeper');
          void source;
          this.saveGame('secret');
        },
        anim: (a) => this.player.play(a),
        progress: (label, ratio) => this.hud.progress(label, ratio),
        lab: (room, samples, doneNote, onDone) => {
          this.input.releasePointer();
          const hint = (txt: string) => this.hud.toast(`💡 ${txt}`, 'hint');
          const sfx = (n: string) => this.audio.play(n as 'click');
          const fin = () => { this.audio.play('success'); onDone(); };
          const opts = { samples, doneNote };
          if (room === 'physical') openLabPhysical(fin, hint, sfx, opts);
          else if (room === 'chemical') openLabChemical(fin, hint, sfx, opts);
          else openLabMicro(fin, hint, sfx, opts);
        },
        ask: (title, html, q, onCorrect) => { this.input.releasePointer(); openAsk(title, html, q, (n) => this.audio.play(n as 'click'), onCorrect); },
      },
    };
    this.zones = new ZoneManager(this.ctx);
    loading.progress(0.3, 'กำลังสร้างภูมิประเทศ แม่น้ำ และเขื่อน...');
    await nextFrame();
    // โหลดรายชื่อไฟล์ GLB ก่อนสร้าง Zone เพราะ NPC ถูกสร้างระหว่างสร้าง Zone
    await loadCharacterManifest();
    this.zones.buildInitial();
    loading.progress(0.65, 'กำลังสร้างตัวละครและ NPC...');
    await nextFrame();
    this.player = new PlayerController(scene, this.col, this.input);
    this.cam = new ThirdPersonCamera(this.world.camera, this.col);
    this.aqua = new Aqua(scene);
    this.checkpoints = new Checkpoints(scene, worldHeight, this.state);
    this.player.onFootstep = (run) => this.audio.play(run ? 'stepRun' : 'step');
    this.player.onJump = () => this.audio.play('jump');
    this.player.onLand = () => this.audio.play('land');
    this.player.onFell = () => this.respawn('ระวังนะ! ห้ามลงไปในน้ำ ฉันพาเธอกลับมาที่ Checkpoint แล้ว');
    this.player.teleport(SPAWN.x, SPAWN.z, SPAWN.yaw);
    this.waypoint = new WaypointSystem(scene, this.col);
    this.waypoint.onReached = (t) => { this.state.data.waypoint = null; this.audio.play('checkpoint'); this.hud.toast(`🧭 ถึงจุดหมายแล้ว: ${t.label}`, 'success'); };
    // จุดหมายของภารกิจ: "ถึงแล้ว" เมื่ออยู่ในระยะกด E ของจุดโต้ตอบที่เป้าหมาย หมุดยังอยู่จนกว่าภารกิจจะคืบหน้า
    this.waypoint.isAtTarget = (t, p) => {
      const d = Math.hypot(p.x - t.x, p.z - t.z);
      if (d < WaypointSystem.ARRIVE_QUEST) return true;
      const cur = this.inter.current;
      if (!cur || d > 6) return false;
      if (t.kind === 'npc' && cur.tag !== 'npc') return false;
      return Math.hypot(cur.pos.x - t.x, cur.pos.z - t.z) < 4;
    };
    this.inter.relevance = (i) => this.questRelevance(i);
    this.waypoint.onArrived = () => {
      this.audio.play('checkpoint');
      const touch = document.body.classList.contains('touch');
      this.hud.toast(`🎯 ถึงเป้าหมายแล้ว ${touch ? 'แตะปุ่มโต้ตอบ' : 'กด E'} เพื่อทำภารกิจต่อ`, 'success');
    };
    this.discovery = new Discovery(() => this.state.data);
    this.discovery.onLandmark = (l) => {
      this.audio.play(l.category === 'secret' ? 'quest' : 'pickup');
      this.hud.toast(`${l.icon} ค้นพบสถานที่: ${l.name}`, 'success');
      const all = LANDMARKS.filter((x) => x.category !== 'junction');
      if (all.every((x) => this.discovery.hasLandmark(x.id))) this.prog.unlock('island_explorer');
    };
    this.npcs.onTalk = (id) => this.talkTo(id);
    this.collectibles.onDropCoins = (n) => this.prog.addCoins(n);
    this.collectibles.onCollect = (k) => { this.audio.play(k === 'drop' ? 'drop' : 'pickup'); this.player.play('pickup'); };
    this.zones.onZoneLoaded = (id) => { if (this.mode === 'playing' && id !== 'A') this.hud?.toast(`โหลดพื้นที่ Zone ${id} แล้ว`); };

    loading.progress(0.85, 'กำลังเตรียมหน้าจอ...');
    await nextFrame();
    this.hud = new HUD();
    this.hud.show(false);
    this.hud.onButton = (b) => this.onHudButton(b);
    this.hud.onUseSlot = (i) => {
      if (this.mode !== 'playing' || this.dialogue.open || anyModalOpen()) return;
      this.selectSlot(i);
      this.useSelected();
    };
    this.hud.fogLayer = () => this.fogLayer();
    this.hud.mmRange = this.settings.minimapRange ?? 80;
    this.hud.mmRotate = !!this.settings.minimapRotate;
    this.hud.onMinimapChange = (range, rotate) => { this.settings.minimapRange = range; this.settings.minimapRotate = rotate; SaveManager.saveSettings(this.settings); };
    this.dialogue = new DialogueBox();
    this.dialogue.getHint = (plan) => {
      if (plan.questId) { const q = this.quests.def(plan.questId); const o = this.quests.currentObjective(q); if (o) return o.hint; }
      return this.quests.hint();
    };
    this.dialogue.getQuest = (id) => this.quests.def(id);
    this.dialogue.sfx = () => this.audio.play('ui');
    this.dialogue.onClose = () => { this.npcs.setTalking(null); this.player.character.lookAt(null); };
    this.dialogue.onAction = (a, plan) => {
      if (a === 'accept' && plan.questId) { this.quests.accept(plan.questId); this.audio.play('accept'); this.saveGame('accept'); this.aqua.say(this.quests.hint(), 8); }
      if (a === 'turnin' && plan.questId) this.quests.turnIn(plan.questId);
      if (a === 'answer' && plan.question) this.askVillager(plan.name, plan.question);
    };
    if (document.body.classList.contains('touch')) this.mobile = new MobileControls(this.input, canvas);
    this.mobile?.show(false);
    this.menu = new MainMenu();
    this.menu.settings = this.settings;
    this.menu.hasSave = () => SaveManager.hasSave();
    this.menu.onNew = () => this.newGame();
    this.menu.onContinue = () => this.continueGame();
    this.menu.onSettings = () => openSettings(this.settings, (s) => this.applySettings(s));
    this.menu.onLangChange = () => this.applySettings(this.settings);
    this.bindEvents();
    this.applySettings(this.settings);
    // ระบบหลังบ้าน: สถิติการเล่น + ค่าเกมที่แก้จาก admin.html (ไม่รอ เกมเปิดได้แม้หลังบ้านล่ม)
    this.quests.rewardMultiplier = () => { const e = activeEvent(analytics.config); return e ? { xp: e.xpMultiplier, coins: e.coinMultiplier } : { xp: 1, coins: 1 }; };
    connectAnalytics(this.quests, () => this.state.data.activeQuest);
    this.menu.live = analytics.config;
    void analytics.init().then((cfg) => {
      this.menu.live = cfg;
      if (this.mode === 'menu' && !this.menu.root.classList.contains('hidden')) this.menu.render();
    });

    loading.progress(1, 'พร้อมแล้ว!');
    await nextFrame();
    loading.hide();
    this.showMenu();
    this.world.renderer.setAnimationLoop(() => this.frame());
    // เปิดให้ทดสอบผ่าน console ได้
    (window as unknown as { mwa: Game }).mwa = this;
    // ข้อมูลผังโลก V3 สำหรับทดสอบผ่าน console (ตำแหน่งสถานที่ ทางเดิน สะพาน)
    (window as unknown as { mwaWorld: unknown }).mwaWorld = await import('../world/debugWorld');
  }

  /** หน้าโหลดตอนเข้าโซน: สร้างโซนข้างเคียง (ความละเอียดต่ำ) รอโมเดลของโซนนี้ และเตรียม shader */
  async enterZone(id: string) {
    if (this.zoneLoading) return;
    this.zoneLoading = true;
    this.zoneLoader ??= new ZoneLoadingScreen();
    const info = zoneDef(id);
    this.zoneLoader.show(`กำลังเข้าสู่ ${info.nameTh}`);
    // V3: บันทึกพื้นที่ที่ค้นพบแล้ว (ใช้กับหมอกบนแผนที่ใน Phase 4)
    const disc = (this.state.data.discovered ??= []);
    const firstVisit = !disc.includes(id);
    if (firstVisit) { disc.push(id); analytics.track('zone', id); }
    const t0 = performance.now();
    try {
      await nextFrame(); await nextFrame();
      await this.zones.enter(id, (p, text) => this.zoneLoader!.progress(p, text), nextFrame);
      // เตรียม shader ล่วงหน้า (ใช้แบบ async เฉพาะเบราว์เซอร์ที่รองรับ KHR_parallel_shader_compile ไม่งั้นข้ามไป)
      const r = this.world.renderer;
      if (r.extensions.has('KHR_parallel_shader_compile')) { try { await r.compileAsync(this.world.scene, this.world.camera); } catch { /* ข้าม */ } }
      this.zoneLoader.progress(1, 'พร้อมแล้ว!');
      const wait = 700 - (performance.now() - t0);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    } catch (e) {
      console.warn('[Zone] เข้าโซนไม่สำเร็จ', e);
      this.zones.setFocus(id);
    }
    this.zoneLoader.hide();
    this.zoneLoading = false;
    // คัตซีนแนะนำโซน: เล่นครั้งแรกที่เข้าโซนนั้น (โซน A เล่นต่อจากคัตซีนเปิดเกม)
    if (firstVisit && id !== 'A') void this.cinematic(`zone_${id.toLowerCase()}` as CinematicId);
  }

  /** เล่นคัตซีน (วิดีโอ + ซับไทย) ครั้งเดียวต่อเซฟ ระหว่างเล่นปิดเสียงเกมไว้ (replay = ผู้เล่นกดดูเอง จึงเล่นแม้ปิดคัตซีนไว้) */
  private async cinematic(id: CinematicId, force = false, replay = false) {
    const key = `cine_${id}`;
    if ((!force && this.state.flag(key)) || cinematicOpen() || (!replay && this.settings.cinematics === false)) return;
    this.state.setFlag(key);
    this.input.releasePointer();
    this.aqua.hideBubble();
    this.audio.setDucked(true);
    const s = this.settings;
    await playCinematic(id, { volume: s.muted ? 0 : Math.min(1, s.master * 1.1), playerPreset: this.player.character.config.id });
    this.audio.setDucked(false);
  }

  /* ---------------------------- โหมดเกม ---------------------------- */
  showMenu() {
    this.mode = 'menu';
    this.hud.show(false);
    this.mobile?.show(false);
    this.dialogue.close();
    this.aqua.hideBubble();
    this.input.releasePointer();
    this.menu.show();
  }

  private beginPlay() {
    requestGameFullscreen();
    this.audio.init();
    this.applySettings(this.settings);
    this.menu.hide();
    this.mode = 'playing';
    this.hud.show(true);
    this.mobile?.show(true);
    this.clock.update();
    const fsHint = fullscreenHint();
    if (fsHint) setTimeout(() => this.hud.toast(fsHint, 'info'), 4000);
  }

  newGame() {
    SaveManager.clear();
    this.state.reset();
    this.quests.refresh();
    this.discovery.reload();
    this.waypoint.set(null);
    this.player.teleport(SPAWN.x, SPAWN.z, SPAWN.yaw);
    this.cam.yaw = SPAWN.yaw + Math.PI; this.cam.pitch = 0.25; this.cam.snap();
    this.aqua.place(this.player.pos);
    this.applyOutfit();
    this.beginPlay();
    this.saveGame('new');
    analytics.startSession('new');
    analytics.track('zone', 'A'); // เริ่มเกมใหม่ที่ Zone A เสมอ (ไม่ผ่านหน้าโหลดโซน)
    this.announceLive();
    let i = 0;
    const lines = [analytics.config.welcomeMessage, ...AQUA.greeting].filter(Boolean);
    const next = () => { if (i < lines.length && this.mode === 'playing') { this.aqua.say(lines[i++], 5.5); setTimeout(next, 5600); } };
    void (async () => {
      await this.cinematic('intro', true);
      await this.cinematic('zone_a', true);
      setTimeout(next, 600);
    })();
  }

  continueGame() {
    const d = SaveManager.load();
    if (!d) { this.newGame(); return; }
    this.state.reset(d);
    this.quests.refresh();
    this.discovery.reload();
    this.waypoint.set(d.waypoint ? { ...d.waypoint, kind: d.waypoint.kind as WaypointTarget['kind'] } : null);
    if (d.unlockedZones.includes('B') || ['B', 'C'].includes(CHECKPOINTS.find((c) => c.id === d.checkpoint)?.zone ?? '')) this.zones.ensure('B');
    const cpZone = CHECKPOINTS.find((c) => c.id === d.checkpoint)?.zone;
    const order = ['C', 'D', 'E', 'F'];
    if (cpZone && order.includes(cpZone)) this.zones.ensure(cpZone); // ZoneManager สร้างโซนก่อนหน้าให้เอง
    this.placeAtCheckpoint();
    this.repairQuestWaypoint();
    this.applyOutfit();
    this.beginPlay();
    analytics.startSession('continue');
    this.announceLive();
    const welcome = analytics.config.welcomeMessage;
    this.aqua.say(welcome ? `${welcome} ${this.quests.hint()}` : `ยินดีต้อนรับกลับมา! ${this.quests.hint()}`, welcome ? 10 : 7);
    this.queueFinale();
  }

  /**
   * ฉากจบพิเศษเมื่อทำภารกิจหลักและภารกิจย่อยครบทุกภารกิจ (เล่นเองครั้งเดียวต่อเซฟ)
   * รอให้บทสนทนา มินิเกม และหน้าต่างอื่นปิดก่อน เซฟเก่าที่ทำครบไว้แล้วจะได้ดูตอนกดเล่นต่อ
   * คนที่เคยดูฉากจบแล้วแต่ยังไม่เคยเห็นฟอร์มลุ้นรางวัล จะเห็นเฉพาะฟอร์ม
   */
  private finaleTimer = 0;
  private queueFinale() {
    clearInterval(this.finaleTimer);
    const due = () => (!this.quests.allDone() ? '' : !this.state.flag('finale_seen') ? 'finale' : this.prizePromptDue() ? 'prize' : '');
    if (!due()) return;
    const from = performance.now() + 2600;
    this.finaleTimer = window.setInterval(() => {
      if (this.mode !== 'playing' || !due()) { clearInterval(this.finaleTimer); return; }
      if (performance.now() < from || this.dialogue.open || anyModalOpen() || cinematicOpen() || this.cine || this.respawning || this.zoneLoading) return;
      clearInterval(this.finaleTimer);
      if (due() === 'prize') { this.openPrize(); return; }
      void this.cinematic('finale', true).then(() => this.openFinale());
    }, 400);
  }

  /** หน้าภาพอวดเพื่อน (เปิดซ้ำได้จากแผงภารกิจ) */
  private openFinale() {
    this.input.releasePointer();
    if (!this.state.flag('finale_seen')) { this.state.setFlag('finale_seen'); this.saveGame('quest'); }
    const { done, total } = this.quests.totals();
    openFinaleScreen({
      stats: {
        quests: done, questTotal: total, score: this.prog.score(), playTime: this.state.data.playTime,
        badges: ACHIEVEMENTS.filter((a) => this.prog.hasAchievement(a.id)).length, badgeTotal: ACHIEVEMENTS.length,
      },
      playerPreset: this.player.character.config.id,
      outfit: this.wardrobe.outfit,
      onReplay: () => void this.cinematic('finale', true, true).then(() => this.openFinale()),
      onPrize: this.prizeAvailable() ? () => this.openPrize() : undefined,
    });
    if (this.prizePromptDue()) this.openPrize();
  }

  /** ลงทะเบียนลุ้นรางวัล: เปิดจากหน้า admin และต้องทำครบทุกภารกิจ */
  private prizeAvailable() { return analytics.enabled && prizeOpen(analytics.config) && this.quests.allDone(); }
  /** ขึ้นฟอร์มให้เองครั้งเดียวต่อเซฟ หลังจากนั้นเปิดได้จากแผงภารกิจและหน้าภาพอวดเพื่อน */
  private prizePromptDue() { return this.prizeAvailable() && !this.state.data.prize?.done && !this.state.flag('prize_prompted'); }

  private openPrize() {
    this.input.releasePointer();
    const d = this.state.data;
    const entry = (d.prize ??= { rid: randomId(20), done: false });
    this.state.setFlag('prize_prompted');
    this.saveGame('quest');
    openPrizeForm({
      endpoint: analytics.endpoint, config: analytics.config.prize, rid: entry.rid, registered: entry.done, playTime: d.playTime,
      onDone: () => { entry.done = true; this.saveGame('quest'); },
    });
  }

  /** ประกาศและกิจกรรมพิเศษจากหน้าหลังบ้าน แสดงตอนเริ่มเล่น */
  private announceLive() {
    const c = analytics.config;
    if (c.announcement.enabled && c.announcement.text) setTimeout(() => this.hud.toast(`📢 ${c.announcement.text}`, c.announcement.style === 'warn' ? 'warn' : 'info'), 1500);
    const e = activeEvent(c);
    if (e) {
      const parts = [e.xpMultiplier > 1 ? `XP x${e.xpMultiplier}` : '', e.coinMultiplier > 1 ? `เหรียญ x${e.coinMultiplier}` : ''].filter(Boolean).join(' • ');
      setTimeout(() => this.hud.toast(`🎉 ${e.name || 'กิจกรรมพิเศษ'}: ${parts} จากทุกภารกิจ${e.end ? ` ถึง ${e.end}` : ''}`, 'success'), 3500);
    }
  }

  private applyOutfit() {
    this.player.setOutfit(this.wardrobe.outfit);
    this.aqua.setOutfit(this.wardrobe.outfit);
  }

  private openShop() {
    openShop({
      wardrobe: this.wardrobe, prog: this.prog,
      playerPreset: this.player.character.config.id,
      sfx: (n) => this.audio.play(n),
    });
  }

  private placeAtCheckpoint() {
    const cp = this.checkpoints.get(this.state.data.checkpoint);
    this.zones.ensure(cp.zone);
    // V3: หาจุดยืนที่ว่างรอบ checkpoint (ไม่ให้เกิดบนป้ายหรือหลังคาที่อยู่ใกล้ฐาน checkpoint)
    const spots: [number, number][] = [[2.2, 0.5], [-2.2, 0.5], [0.5, 2.4], [0.5, -2.4], [3.2, 3.2], [-3.2, -3.2], [3.2, -3.2], [-3.2, 3.2]];
    let [sx, sz] = [cp.x + 2.2, cp.z + 0.5];
    for (const [dx, dz] of spots) {
      const x = cp.x + dx, z = cp.z + dz, g = worldHeight(x, z);
      if (this.zones.lockedAt(x, z) || this.col.collides(x, z, g, 1.7, 0.4)) continue;
      if (this.col.groundHeight(x, z, g + 3) - g > 0.6) continue;
      [sx, sz] = [x, z];
      break;
    }
    this.player.teleport(sx, sz, this.player.facing);
    this.cam.yaw = this.player.facing + Math.PI;
    this.cam.snap();
    this.aqua.place(this.player.pos);
  }

  respawn(msg: string) {
    if (this.respawning) return;
    this.respawning = true;
    this.fade.classList.add('on');
    setTimeout(() => {
      this.placeAtCheckpoint();
      this.fade.classList.remove('on');
      this.respawning = false;
      this.aqua.say(msg, 5);
    }, 380);
  }

  saveGame(reason: string) {
    const ok = SaveManager.save(this.state.data);
    if (!ok && reason === 'manual') this.hud.toast('บันทึกไม่สำเร็จ (เบราว์เซอร์ไม่อนุญาต LocalStorage)', 'warn');
    if (ok && reason === 'manual') this.hud.toast('💾 บันทึกเกมแล้ว', 'success');
    return ok;
  }

  applySettings(s: GameSettings) {
    this.settings = s;
    SaveManager.saveSettings(s);
    this.audio.volumes = { master: s.master, music: s.music, sfx: s.sfx, muted: s.muted };
    this.audio.applyVolumes();
    if (this.world.quality !== s.graphics) this.world.applyQuality(s.graphics);
    if (this.cam) { this.cam.sensitivity = s.mouseSensitivity; this.cam.invertY = s.invertY; }
    if (this.hud) { this.hud.mmRotate = !!s.minimapRotate; this.hud.mmRange = s.minimapRange ?? this.hud.mmRange; }
    this.player?.setPreset(s.playerModel === 'female' ? 'player_female' : 'player');
    // เปลี่ยนภาษา: บันทึกเกมที่เล่นอยู่ แล้วโหลดหน้าใหม่ (ข้อความในฉาก 3D และข้อมูลเกมสร้างครั้งเดียวตอนเปิด)
    if (s.language !== getLanguage()) {
      if (this.mode === 'playing') this.saveGame('language');
      location.reload();
    }
  }

  /* ---------------------------- เหตุการณ์ ---------------------------- */
  private bindEvents() {
    bus.on('toast', (e) => this.hud.toast(e.text, e.kind));
    bus.on('checkpoint', (e) => {
      const cp = CHECKPOINTS.find((c) => c.id === e.id)!;
      this.audio.play('checkpoint');
      if (this.state.data.visitedCheckpoints.length >= CHECKPOINTS.length) this.prog.unlock('explorer');
      const ok = this.saveGame('checkpoint');
      this.hud.toast(`🚩 Checkpoint: ${cp.name}${ok ? ' • บันทึกเกมแล้ว' : ''}`, 'success');
      // Checkpoint ที่ 2: บอกว่าเดินทางด่วนได้แล้ว (ผู้เล่นหลายคนไม่รู้ว่ามีระบบนี้)
      if (this.state.data.visitedCheckpoints.length === 2 && !this.state.flag('tip_fast_travel')) {
        this.state.setFlag('tip_fast_travel');
        setTimeout(() => this.aqua.say('Checkpoint ทุกจุดที่เคยแตะ ใช้เดินทางด่วนได้นะ! เปิดแผนที่ (M) แล้วกดปุ่ม ⚡ เดินทางด่วน ไม่ต้องเดินย้อนไกล ๆ', 9), 1500);
      }
    });
    bus.on('quest:completed', (e) => {
      const q = this.quests.def(e.quest);
      this.audio.play('quest');
      this.player.play('celebrate');
      const got = this.quests.reward(e.quest);
      this.hud.banner(`ภารกิจสำเร็จ! ${mainTitle(q)}`, `+${got.xp} XP • 💧 +${got.coins}${activeEvent(analytics.config) ? ' 🎉' : ''}`);
      this.guideToNextQuest();
      // ครั้งแรกที่เหรียญพอซื้อของ: บอกว่ามีร้านแต่งตัว
      if (this.prog.coins >= CHEAPEST_PRICE && !this.state.flag('tip_shop')) {
        this.state.setFlag('tip_shop');
        const touch = document.body.classList.contains('touch');
        setTimeout(() => this.hud.toast(`👕 เหรียญพอซื้อของในร้านแต่งตัวแล้ว! ${touch ? 'แตะ' : 'กด B หรือคลิก'}ช่องเหรียญ 💧 ด้านบน`, 'hint'), 9000);
      }
      this.saveGame('quest');
      const phase = Number(Object.keys(PHASE_FINAL_QUESTS).find((k) => PHASE_FINAL_QUESTS[+k] === e.quest) ?? 0);
      if (phase && !this.state.flag(`completion_p${phase}`)) {
        this.state.setFlag(`completion_p${phase}`);
        this.saveGame('quest');
        if (phase === 4 && this.quests.allMainDone()) analytics.track('complete');
        if (phase === 4) setTimeout(() => this.playEnding(() => void this.cinematic('ending', true).then(() => this.showCompletion(4))), 2600);
        else setTimeout(() => this.showCompletion(phase), 2600);
      } else if (!this.quests.allDone()) {
        setTimeout(() => this.aqua.say(this.quests.hint(), 8), 2600);
      }
      this.queueFinale();
    });
    bus.on('quest:ready', () => { this.audio.play('success'); this.saveGame('ready'); this.refreshQuestWaypoint(); });
    bus.on('quest:updated', () => { this.saveGame('progress'); this.refreshQuestWaypoint(); });
    bus.on('quest:accepted', () => {
      this.refreshQuestWaypoint();
      // รับภารกิจแล้วเป้าหมายแรกอยู่ไกล: แนะนำเดินทางด่วน (รอบทสนทนาปิดก่อน)
      setTimeout(() => { const w = this.questWaypoint(); if (w && w.kind === 'quest') this.suggestFastTravel(w, 8500); }, 0);
    });
    bus.on('save', (e) => this.saveGame(e.reason));
    bus.on('wardrobe:changed', () => this.applyOutfit());
    bus.on('level:up', (e) => {
      const lv = LEVELS.find((l) => l.level === e.level)!;
      this.audio.play('levelup');
      this.hud.banner(`เลเวลอัป! Lv.${lv.level}`, joinTitle(lv, ' • '));
    });
    bus.on('achievement', (e) => {
      const a = ACHIEVEMENTS.find((x) => x.id === e.id)!;
      this.hud.toast(`🏅 ได้รับเหรียญ: ${a.icon} ${a.name}`, 'success');
    });
    bus.on('zone:unlocked', (e) => {
      this.zones.ensure(e.zone);
      this.hud.banner(`🔓 ปลดล็อก Zone ${e.zone}`, `${zoneDef(e.zone).shortTh} • ประตูเปิดแล้ว`);
    });
    bus.on('item:collected', (e) => {
      if (e.item === 'raw_sample') { this.prog.unlock('sampler'); this.player.play('inspect'); }
    });
  }

  /** กด E / ปุ่มโต้ตอบ: ผู้เล่นทำท่ากดปุ่ม/โต้ตอบ (ยกเว้นตอนคุยกับ NPC) */
  private triggerInteract() {
    const cur = this.inter.current;
    if (!cur) return;
    if (cur.tag !== 'npc') {
      this.player.faceTowards(cur.pos.x, cur.pos.z);
      this.player.play('interact');
    }
    this.inter.trigger();
  }

  private talkTo(id: string) {
    if (this.dialogue.open) return;
    if (!this.state.data.talked.includes(id)) {
      this.state.data.talked.push(id);
      const def = NPCS.find((n) => n.id === id);
      if (def?.firstTalkAchievement) this.prog.unlock(def.firstTalkAchievement);
    }
    this.input.releasePointer();
    this.npcs.setTalking(id);
    const head = this.npcs.headOf(id);
    if (head) { this.player.faceTowards(head.x, head.z); this.player.character.lookAt(head); }
    this.aqua.hideBubble();
    this.dialogue.show(this.quests.dialogueFor(id));
    bus.emit('npc:talk', { npc: id });
  }

  /** ภารกิจย่อย Water Q&A: ชาวบ้านถาม ผู้เล่นเลือกคำตอบ (ตอบผิดลองใหม่ได้) */
  private askVillager(name: string, v: VillagerQuestion) {
    const explain = v.source ? `${v.q.explain}<br><small>ที่มา: ${v.source}</small>` : v.q.explain;
    this.ctx.ui.ask(v.topic, `<b>${name}:</b> ${v.lines[0]}`, { ...v.q, explain }, () => {
      this.quests.answerQuestion(v);
      const left = VILLAGER_QUESTIONS.filter((x) => this.quests.openQuestion(x.npc)).length;
      if (left) this.hud.toast(`💬 ตอบคำถามชาวบ้านแล้ว เหลืออีก ${left} คน`, 'success');
    });
  }

  private info(title: string, html: string) {
    this.input.releasePointer();
    const m = openModal(title);
    m.body.innerHTML = html;
    const b = el('button', 'btn', 'เข้าใจแล้ว 👍');
    b.addEventListener('click', () => m.close());
    m.foot.appendChild(b);
    this.audio.play('ui');
  }

  private openMinigame(id: MinigameId, practice = false) {
    this.input.releasePointer();
    const sfx = (n: string) => this.audio.play(n as 'click');
    const hint = (txt: string) => this.hud.toast(`💡 ${txt}`, 'hint');
    const done = (flag: string, aqua: string) => () => {
      // โหมดฝึกซ้ำ: ไม่เปลี่ยนสถานะเกม ไม่นับเป็นภารกิจ และไม่ได้รางวัลซ้ำ
      if (practice) { this.hud.toast('ฝึกซ้ำสำเร็จ! (โหมดฝึก ไม่ได้รับรางวัลซ้ำ)', 'success'); this.audio.play('success'); return; }
      this.state.setFlag(flag);
      bus.emit('minigame:complete', { id });
      this.aqua.say(aqua, 7);
    };
    switch (id) {
      case 'flow_puzzle': openFlowPuzzle(done('gate_open', 'ประตูน้ำเปิดแล้ว! ดูลูกศรบนคลองสิ น้ำไหลไปทางตะวันออก กลับไปบอกช่างสมชายนะ'), hint, sfx); break;
      case 'pump_panel': openPumpPanel(done('pump_running', 'ได้ยินเสียงเครื่องจักรไหม? ปั๊มกำลังส่งน้ำดิบไปโรงงานแล้ว ไปรายงานวิศวกรนทีกันเถอะ'), hint, sfx); break;
      case 'raw_lab': openRawLab(() => { if (this.inv.has('raw_sample')) this.inv.remove('raw_sample', 1); done('raw_lab_done', 'ตรวจน้ำดิบครบแล้ว! กลับไปรายงาน ดร.ใสใจ หน้าห้องปฏิบัติการนะ')(); }, hint, sfx); break;
      case 'jar_test': openJarTest(done('jar_done', 'ได้ปริมาณสารที่เหมาะสมแล้ว! ไปบอกพี่กมลที่ทางเดินระหว่างถังตกตะกอนกับถังกรองกัน'), hint, sfx); break;
      case 'sed_lab': openSedLab(done('sed_done', 'ถังตกตะกอนทำงานดีแล้ว ฟล็อกจมลงก้นถังเกือบหมด กลับไปหาพี่กมลกัน'), hint, sfx); break;
      case 'filter_build': openFilterBuilder(done('filter_built', 'ดูสิ ถังกรองมีน้ำเต็มแล้ว! ไปบอกช่างแก้วว่าถังพร้อมใช้งาน'), hint, sfx); break;
      case 'chlorine_lab': openChlorineLab(done('chlorine_ok', 'ไฟที่อาคารคลอรีนเปลี่ยนเป็นสีเขียวแล้ว! ไปรายงานพี่กมลกันเถอะ'), hint, sfx); break;
      case 'lab_physical': openLabPhysical(done('lab_physical_done', this.labNext()), hint, sfx); break;
      case 'lab_chemical': openLabChemical(done('lab_chemical_done', this.labNext()), hint, sfx); break;
      case 'lab_micro': openLabMicro(done('lab_micro_done', this.labNext()), hint, sfx); break;
      case 'lab_report': openLabReport(done('lab_report_done', 'แปลผลเสร็จแล้ว! ดูจอสิ ขวด A ผ่าน ส่วนขวด B และ C ไม่ผ่าน ไปรายงาน ดร.พิมพ์ที่ลานหน้าอาคารกัน'), hint, sfx); break;
      case 'clear_release': openClearRelease(done('clear_released', 'ไฟที่แผงควบคุมเป็นสีเขียวแล้ว วาล์วส่งน้ำเปิดแล้ว! กลับไปรายงานพี่กมลกันเถอะ'), hint, sfx); break;
      case 'pipe_puzzle': openPipePuzzle(done('pipe_connected', this.q11Next('puzzle')), hint, sfx); break;
      case 'leak_fix': openLeakFix(done('leak_fixed', this.q11Next('leak')), hint, sfx); break;
      case 'tap_test': openTapTest(done('tap_tested', 'น้ำจากก๊อกบ้านป้าสมศรีผ่านทุกค่า! ต่อไปลองไปดูถังเก็บน้ำข้างบ้านนะ'), hint, sfx); break;
      case 'home_check': openHomeCheck(done('home_checked', 'ปิดฝาถังให้แล้ว! อย่าลืมปิดก๊อกที่เปิดทิ้งไว้ในชุมชน และแวะดูระบบน้ำของโรงพยาบาลนะ'), hint, sfx); break;
      case 'advice_quiz': openQuizSet('advice', done('advice_posted', 'ติดคำแนะนำบนบอร์ดชุมชนแล้ว! ทุกคนจะได้ช่วยกันประหยัดน้ำ'), hint, sfx); break;
      case 'solar_quiz': openQuizSet('solar', done('solar_quiz_done', 'เยี่ยม! แผงโซลาร์ช่วยลดค่าไฟของเครื่องสูบน้ำได้'), hint, sfx); break;
      case 'pollution_lab': openPollutionLab(done('pollution_tested', 'เธอเป็นนักสืบมลพิษตัวจริง! การปกป้องแหล่งน้ำคือการป้องกันที่ดีที่สุด'), hint, sfx); break;
    }
  }

  /** ฉากจบ: น้ำเดินทางจากแหล่งน้ำถึงก๊อกบ้าน แล้วมอบรางวัล Water Guardian */
  playEnding(onDone: () => void) {
    for (const z of ['B', 'F']) this.zones.ensure(z);
    this.zones.showAll(true);
    this.input.releasePointer();
    this.dialogue.close();
    this.aqua.hideBubble();
    // พิกัดเดิมของแต่ละโซน → พิกัดโลก (V3)
    const V = (x: number, y: number, z: number) => { const w = legacyToWorld(x, z, y); return new THREE.Vector3(w.x, w.y, w.z); };
    const shots = [
      { from: V(-40, 26, 40), to: V(-70, 22, 30), look: V(-62, 0, -10), dur: 5, text: '💧 น้ำเริ่มต้นจากแหล่งน้ำธรรมชาติ ที่ทุกคนต้องช่วยกันปกป้อง' },
      { from: V(60, 20, 46), to: V(100, 18, 44), look: V(105, 2, 12), dur: 4.5, text: '⚙️ คลองและสถานีสูบส่งน้ำดิบไปยังโรงงานผลิตน้ำ' },
      { from: V(150, 26, 50), to: V(205, 24, 48), look: V(185, 0, 12), dur: 5, text: '🏭 โรงงานทำให้น้ำสะอาด: ตกตะกอน กรอง และฆ่าเชื้อด้วยคลอรีน' },
      { from: V(258, 16, 46), to: V(290, 15, 44), look: V(274, 2, 12), dur: 4.5, text: '🔬 ห้องปฏิบัติการตรวจยืนยันคุณภาพน้ำก่อนส่งจ่าย (ข้อมูลในเกมเป็นข้อมูลจำลอง)' },
      { from: V(330, 18, 44), to: V(362, 22, 40), look: V(355, 4, 4), dur: 4.5, text: '🚰 สถานีสูบจ่ายและหอถังสูงส่งน้ำผ่านท่อไปทั่วชุมชน' },
      { from: V(398, 14, 44), to: V(426, 16, 40), look: V(414, 2, 18), dur: 5.5, text: '🏘️ น้ำสะอาดถึงบ้าน โรงเรียน และโรงพยาบาล ขอบคุณผู้พิทักษ์สายน้ำ!' },
    ];
    const cap = el('div', 'ending-cap');
    const skip = el('button', 'btn white small ending-skip', 'ข้ามฉากจบ ⏭');
    skip.addEventListener('click', (e) => { e.stopPropagation(); this.finishEnding(); });
    uiRoot().append(cap, skip);
    document.body.classList.add('ending-bars');
    this.hud.show(false);
    this.mobile?.show(false);
    this.audio.play('quest');
    this.cine = { t: 0, shots, cap, skip, done: onDone };
  }

  private updateEnding(dt: number) {
    const c = this.cine!;
    if (this.input.wasPressed('Escape')) { this.finishEnding(); return; }
    c.t += dt;
    let t = c.t, i = 0;
    while (i < c.shots.length && t > c.shots[i].dur) { t -= c.shots[i].dur; i++; }
    if (i >= c.shots.length) { this.finishEnding(); return; }
    const s = c.shots[i];
    const u = t / s.dur, e = u * u * (3 - 2 * u);
    const cam = this.world.camera;
    cam.position.lerpVectors(s.from, s.to, e);
    cam.lookAt(s.look);
    this.cineFocus.copy(s.look).lerp(cam.position, 0.3);
    if (c.cap.textContent !== s.text) c.cap.textContent = s.text;
    c.cap.style.opacity = String(Math.min(1, u * 5, (1 - u) * 5));
  }

  private finishEnding() {
    const c = this.cine;
    if (!c) return;
    this.cine = null;
    this.zones.showAll(false);
    c.cap.remove();
    c.skip.remove();
    document.body.classList.remove('ending-bars');
    const lvBefore = this.prog.level.level;
    this.state.setFlag('guardian');
    this.prog.unlock('water_guardian');
    if (this.prog.level.level > lvBefore) bus.emit('level:up', { level: this.prog.level.level });
    bus.emit('progress:changed', {});
    this.saveGame('quest');
    this.hud.show(true);
    this.mobile?.show(true);
    this.cam.snap();
    c.done();
  }

  /** ข้อความของ Aqua หลังจบแต่ละขั้นของภารกิจที่ 11 */
  private q11Next(cur: 'puzzle' | 'leak') {
    const other = cur === 'puzzle' ? 'leak' : 'puzzle';
    if (this.quests.isActive('q11') && !this.quests.isObjectiveDone('q11', other)) return cur === 'puzzle' ? 'ต่อท่อครบแล้ว! แต่ยังมีท่อแตกข้างถนนฝั่งใต้ ไปช่วยช่างนกซ่อมกัน' : 'ซ่อมท่อเสร็จแล้ว! น้ำหยุดรั่วแล้ว ต่อไปไปต่อท่อที่ศูนย์ควบคุมเครือข่ายหน้าสถานีนะ';
    return 'งานระบบจ่ายน้ำเสร็จครบแล้ว! กลับไปรายงานพี่ประสิทธิ์หน้าสถานีสูบจ่ายกัน';
  }

  /** ข้อความของ Aqua หลังจบแต่ละห้องในภารกิจที่ 9 */
  private labNext() {
    const names: Record<string, string> = { lab_physical_done: 'ห้องกายภาพ', lab_chemical_done: 'ห้องเคมี', lab_micro_done: 'ห้องจุลชีววิทยา' };
    const left = Object.keys(names).filter((f) => !this.state.flag(f));
    // ข้อความสร้างตอนเปิดมินิเกม (ห้องที่กำลังทำยังไม่ถูกตั้ง flag) จึงลบออก 1 ห้อง
    return left.length > 1 ? `บันทึกผลแล้ว! ยังเหลือ ${left.length - 1} ห้อง ลองไปห้องถัดไปนะ` : 'ตรวจครบทั้ง 3 ห้องแล้ว! ไปแปลผลที่จอแสดงผลใหญ่หน้าอาคารกัน';
  }

  private showCompletion(phase: number) {
    this.input.releasePointer();
    openCompletionScreen(phase, this.quests, this.prog, this.state.data.playTime, () => {
      const msg: Record<number, string> = {
        1: 'ประตูไป Zone C เปิดแล้ว! เดินตามถนนไปทางตะวันออกเพื่อไปโรงงานผลิตน้ำ แล้วคุยกับ ดร.ใสใจ นะ',
        2: 'ประตูไป Zone D เปิดแล้ว! ออกทางตะวันออกของโรงงาน ข้ามสะพานลำธารไปทางแยกกลางเกาะ แล้วขึ้นเนินทางเหนือไปศูนย์ห้องปฏิบัติการ คุยกับ ดร.พิมพ์ นะ',
        3: 'ประตูไป Zone E เปิดแล้ว! กลับไปทางแยกกลางเกาะ แล้วเดินลงใต้ไปสถานีสูบจ่าย คุยกับพี่ประสิทธิ์นะ',
      };
      this.aqua.say(msg[phase] ?? AQUA.phaseDoneHint, 9);
    });
  }

  private onHudButton(b: 'quest' | 'map' | 'inv' | 'hint' | 'pause' | 'wq' | 'interact' | 'cycle' | 'shop') {
    if (this.mode !== 'playing') return;
    this.audio.play('ui');
    this.input.releasePointer();
    if (b === 'interact') { this.triggerInteract(); return; }
    if (b === 'cycle') { this.inter.cycle(); return; }
    if (this.dialogue.open) return;
    if (anyModalOpen() && b !== 'hint') return;
    if (b === 'quest') openQuestPanel(this.quests, (id) => { this.state.data.activeQuest = id; }, () => this.openFinale(), () => openCompletionScreen(4, this.quests, this.prog, this.state.data.playTime, () => undefined), this.prizeAvailable() ? () => this.openPrize() : undefined);
    if (b === 'map') this.openAtlas();
    if (b === 'inv') openInventoryPanel(this.inv, this.prog, (id) => this.useItem(id), () => this.openShop());
    if (b === 'shop') this.openShop();
    if (b === 'hint') this.aqua.say(this.quests.hint(), 9);
    if (b === 'pause') this.openPause();
    if (b === 'wq') this.openWQInfo();
  }

  private openPause() {
    if (anyModalOpen()) return;
    this.input.releasePointer();
    openPauseMenu({
      resume: () => {},
      save: () => this.saveGame('manual'),
      checkpoint: () => this.respawn('กลับมาที่ Checkpoint ล่าสุดแล้ว'),
      settings: () => openSettings(this.settings, (s) => this.applySettings(s)),
      controls: () => openHowToPlay(),
      mainMenu: () => { this.saveGame('menu'); this.showMenu(); },
    });
  }

  private openWQInfo() {
    const st = this.wq.stageAt(this.player.pos.x, this.player.pos.z);
    const params = WQ_PARAMS.map((p) => `<li><b>${p.name}</b> — ${p.description}</li>`).join('');
    this.info('💧 สถานะคุณภาพน้ำ (ข้อมูลจำลอง)', `${wqTable(st.id)}<h4>พารามิเตอร์หมายถึงอะไร?</h4><ul>${params}</ul><p>📌 ค่าคุณภาพน้ำแยกจาก <b>คะแนนเกม</b> ทั้งหมด การทำภารกิจสำเร็จไม่ได้ทำให้ค่าเหล่านี้ดีขึ้นเอง และ <b>น้ำใสไม่ได้แปลว่าปลอดภัยเสมอไป</b></p>`);
  }

  private selectSlot(i: number) {
    this.inv.selected = i;
    this.audio.play('ui');
    const it = this.inv.selectedItem();
    if (it) this.hud.showItemName(it.id);
  }
  private useSelected() {
    const it = this.inv.selectedItem();
    if (!it) return;
    this.hud.showItemName(it.id);
    this.useItem(it.id);
  }

  useItem(id: string) {
    const def = ITEMS[id];
    if (!def || !this.inv.has(id)) return;
    const p = this.player.pos;
    switch (id) {
      case 'trash_bag': this.hud.toast(`🛍️ ในถุงมีขยะ ${this.inv.count('trash')} ชิ้น${this.quests.isActive('q01') ? ' (เป้าหมาย 5 ชิ้น)' : ''}`); break;
      case 'sample_bottle': {
        // Water Quality Explorer: ใช้ขวดที่ก๊อกเก็บตัวอย่างของบ้านในชุมชน
        if (this.inter.current?.tag === 'wq_house_sample') { this.inter.trigger(); break; }
        const sp = this.inter.get('sampling_point');
        if (sp && sp.pos.distanceTo(p) < 4.5) collectSample(this.ctx);
        else this.hud.toast('🧪 ขวดนี้ใช้ได้ที่ "จุดเก็บตัวอย่างน้ำ" ริมแม่น้ำ (ดูบนแผนที่)', 'warn');
        break;
      }
      case 'raw_sample': this.info('ตัวอย่างน้ำดิบ 🫙', `<p>น้ำดิบดูขุ่นเล็กน้อย การดูด้วยตาเปล่าบอกไม่ได้ว่าน้ำปลอดภัยหรือไม่ ต้องตรวจในห้องปฏิบัติการ</p>${wqTable('river')}`); break;
      case 'field_guide': {
        const known = QUESTS.filter((q) => this.quests.rt(q.id).state === 'completed').flatMap((q) => q.knowledge ?? []);
        this.info('📘 คู่มือนักสำรวจ', `<h4>ความรู้ที่เก็บได้</h4>${known.length ? `<ul>${known.map((k) => `<li>${k}</li>`).join('')}</ul>` : '<p>ยังไม่มี ลองทำภารกิจเพื่อเก็บความรู้นะ</p>'}<h4>เส้นทางของน้ำประปา</h4><p>แหล่งน้ำดิบ ➜ คลองส่งน้ำดิบ ➜ สถานีสูบน้ำดิบ ➜ โรงงานผลิตน้ำ (เติมสารสร้างตะกอน ➜ กวนเร็ว ➜ กวนช้า ➜ ตกตะกอน ➜ กรอง ➜ ฆ่าเชื้อ) ➜ ถังเก็บน้ำใส ➜ ห้องปฏิบัติการตรวจคุณภาพ ➜ สถานีสูบจ่าย ➜ ท่อประปา ➜ บ้านของเรา</p>`);
        break;
      }
      case 'wq_knowledge_card': this.info('🃏 บัตรความรู้คุณภาพน้ำชุมชน', knowledgeCardHtml()); break;
      case 'water_passport': openWaterPassport(this.state); this.audio.play('ui'); break;
      case 'wq_report': this.info('📑 รายงานผลตรวจคุณภาพน้ำ (ข้อมูลจำลอง)', reportHtml()); break;
      case 'raw_report': this.info('📋 รายงานผลน้ำดิบเข้าโรงงาน (ข้อมูลจำลอง)', `${wqTable('inlet')}<p>ความเค็ม (Salinity): 0.12 ppt (จำลอง)</p><p>สรุป: น้ำดิบขุ่นปานกลาง ต้องเติมสารสร้างตะกอน แล้วผ่านการตกตะกอน กรอง และฆ่าเชื้อ</p>`); break;
      case 'jar_card': {
        const J = PHASE2_SIM.jar;
        this.info('⚗️ บัตรผลจาร์เทสต์ (ข้อมูลจำลอง)', `<table class="wq-table"><tr><th>สาร (mg/L)</th><th>ความขุ่น (NTU)</th><th>pH</th></tr>${J.doses.map((d, i) => `<tr${i === J.best ? ' style="background:#e8f5e9;font-weight:700"' : ''}><td>${d}</td><td>${J.turbidity[i]}</td><td>${J.ph[i]}</td></tr>`).join('')}</table><p>ปริมาณที่เหมาะสมของน้ำดิบวันนี้คือ <b>${J.doses[J.best]} mg/L</b> ใส่มากกว่านี้ไม่ได้ช่วยให้ใสขึ้น</p>`);
        break;
      }
      case 'pump_pass':
        if (worldToLegacy(p.x, p.z).x > 80) this.aqua.say('แสดงบัตรผ่านแล้ว! วิศวกรนทีรอเธออยู่หน้าสถานีสูบน้ำ');
        else this.hud.toast('🪪 บัตรนี้ใช้แสดงตัวที่สถานีสูบน้ำดิบ (ปลายคลองทางตะวันออก)');
        break;
      default: this.hud.toast(`${def.icon} ${def.name}: ${def.description}`);
    }
  }

  private camDir = new THREE.Vector3();
  mapData(): MapDynamic {
    const marks: Record<string, string> = {};
    for (const n of NPCS) marks[n.id] = this.quests.markerFor(n.id);
    this.world.camera.getWorldDirection(this.camDir);
    const d = this.state.data;
    return {
      player: { x: this.player.pos.x, z: this.player.pos.z, facing: this.player.facing },
      camYaw: -Math.PI / 2 - Math.atan2(this.camDir.z, this.camDir.x),
      markers: this.quests.markers(),
      npcMarks: marks,
      checkpoint: d.checkpoint,
      visited: d.visitedCheckpoints,
      unlocked: d.unlockedZones,
      discovered: this.discovery.discovered(),
      fog: this.settings.mapFog !== false,
      explored: (x, z) => this.discovery.cell(Math.floor((x - MAP_WORLD.minX) / FOG_CELL), Math.floor((z - MAP_WORLD.minZ) / FOG_CELL)),
      waypoint: this.waypoint.target,
      route: this.waypoint.route,
    };
  }

  /** ชั้นหมอกของแผนที่ (วาดใหม่เฉพาะเมื่อพื้นที่ที่ค้นพบเปลี่ยน) */
  private fogLayer() {
    if (this.settings.mapFog === false) return null;
    const key = `${this.discovery.version}|${this.state.data.unlockedZones.join('')}`;
    if (key !== this.fogKey || !this.fogCanvas) {
      this.fogKey = key;
      this.fogCanvas = renderFog(this.fogCanvas, this.discovery, (id) => this.state.data.unlockedZones.includes(id));
      this.fogCanvas._v = (this.fogCanvas._v ?? 0) + 1;
    }
    return this.fogCanvas;
  }

  setWaypoint(t: WaypointTarget | null) {
    this.waypoint.set(t);
    this.state.data.waypoint = t ? { x: t.x, z: t.z, label: t.label, kind: t.kind } : null;
  }

  /** จุดที่ใกล้ที่สุดของเป้าหมายที่กำลังทำ (หรือผู้มอบภารกิจถัดไป) เป็นจุดหมาย */
  questWaypoint(): WaypointTarget | null {
    const p = this.player.pos;
    const nearest = <T extends { x: number; z: number }>(list: T[]): T | undefined =>
      list.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    const o = nearest(this.quests.navSpots());
    if (o) return { x: o.x, z: o.z, label: o.text, kind: 'quest' };
    // ภารกิจหลักถัดไปมาก่อน (ไม่ใช่แค่ NPC ที่มี ! ใกล้ที่สุด)
    const next = this.quests.nextAvailableMain();
    const npc = next?.giver ? NPCS.find((n) => n.id === next.giver && this.quests.markerFor(n.id) === '!') : undefined;
    if (npc) { const w = legacyToWorld(npc.x, npc.z); return { x: w.x, z: w.z, label: `คุยกับ${npc.name} (${next!.titleTh})`, kind: 'npc' }; }
    const g = nearest(this.quests.markers().filter((m) => m.kind === 'giver'));
    return g ? { x: g.x, z: g.z, label: 'ผู้มอบภารกิจถัดไป', kind: 'npc' } : null;
  }

  /** ข้อมูลเป้าหมายของภารกิจที่กำลังทำ (คำนวณใหม่ไม่เกิน ~4 ครั้ง/วินาที) */
  private relCache: { at: number; keys: Set<string>; spots: { x: number; z: number }[] } = { at: -1, keys: new Set(), spots: [] };
  private questTargets() {
    const now = performance.now();
    if (now - this.relCache.at < 250) return this.relCache;
    const keys = new Set<string>();
    for (const q of QUESTS) {
      const st = this.quests.rt(q.id).state;
      if (st === 'active') for (const o of q.objectives) { if (o.type !== 'return' && !this.quests.objectiveDone(q, o)) keys.add(o.target); }
      else if (st === 'ready') { const r = q.objectives.find((o) => o.type === 'return'); if (r) keys.add(r.target); }
      else if (st === 'available' && q.giver) keys.add(q.giver);
    }
    if (this.quests.needsChiefIntro()) keys.add('chief');
    const spots = this.quests.markers().filter((m) => m.kind === 'objective').map((m) => ({ x: m.x, z: m.z }));
    this.relCache = { at: now, keys, spots };
    return this.relCache;
  }

  /**
   * คะแนนพิเศษของจุดโต้ตอบที่เกี่ยวกับภารกิจที่กำลังทำ ให้ปุ่ม E เลือกจุดนั้นก่อนป้าย/ตู้ข้าง ๆ
   * - ตรงกับเป้าหมายภารกิจ (tag/id/NPC ที่ต้องคุยหรือส่งงาน) = +3
   * - อยู่ใกล้หมุดเป้าหมายบนแผนที่ (จุดของมินิเกมที่ tag ไม่ตรงชื่อเป้าหมาย) = +2.5
   */
  private questRelevance(i: { id: string; tag: string; pos: THREE.Vector3 }) {
    const { keys, spots } = this.questTargets();
    // คนที่มี 💬 บนหัวมาก่อนจุดอื่นข้างตัว (เช่น ลุงศักดิ์ยืนติดรถที่กำลังล้าง)
    if (i.tag === 'npc' && this.quests.openQuestion(i.id.replace(/^npc_/, ''))) return 4.5;
    if (keys.has(i.tag) || keys.has(i.id)) return 3;
    if (i.tag === 'npc' && keys.has(i.id.replace(/^npc_/, ''))) return 3;
    if (i.tag !== 'npc' && spots.some((p) => Math.hypot(p.x - i.pos.x, p.z - i.pos.z) < 3.5)) return 2.5;
    return 0;
  }

  /** ภารกิจคืบหน้า: ถ้ากำลังนำทางไปเป้าหมายภารกิจอยู่ ให้ย้ายหมุดไปเป้าหมายถัดไป (หรือเอาออกถ้าไม่มีแล้ว) */
  private refreshQuestWaypoint() {
    if (!WaypointSystem.sticky(this.waypoint.target)) return;
    // รอให้สถานะภารกิจอัปเดตครบก่อน (บางภารกิจตั้ง flag หลังส่ง event)
    setTimeout(() => {
      if (!WaypointSystem.sticky(this.waypoint.target)) return;
      this.setWaypoint(this.questWaypoint());
    }, 0);
  }

  /** หมุดภารกิจในเซฟที่ไม่ตรงกับเป้าหมายที่ทำได้ตอนนี้ (เช่น เซฟจากเวอร์ชันก่อนที่ชี้ผิดขั้น): หาจุดใหม่ */
  private repairQuestWaypoint() {
    const t = this.waypoint.target;
    if (t?.kind !== 'quest') return;
    if (!this.quests.objectiveSpots().some((s) => s.text === t.label && Math.hypot(s.x - t.x, s.z - t.z) < 0.5)) this.setWaypoint(this.questWaypoint());
  }

  /** หลังส่ง/จบภารกิจ: เปิดลูกศรนำทางบนพื้นไปยังภารกิจถัดไปทันที (ถึงแล้วลูกศรหายเอง) */
  private guideToNextQuest() {
    const w = this.questWaypoint();
    if (!w) { if (this.waypoint.target?.kind === 'quest' || this.waypoint.target?.kind === 'npc') this.setWaypoint(null); return; }
    const p = this.player.pos;
    // ผู้มอบภารกิจถัดไปยืนอยู่ตรงหน้าแล้ว (เช่น คนเดิม) ไม่ต้องนำทาง
    if (Math.hypot(w.x - p.x, w.z - p.z) < 6) { this.setWaypoint(null); return; }
    this.setWaypoint(w);
    setTimeout(() => this.hud.toast(`🧭 เดินตามลูกศรสีเหลืองบนพื้นไปยังภารกิจถัดไป: ${w.label}`, 'info'), 1400);
    this.suggestFastTravel(w);
  }

  /** เป้าหมายถัดไปอยู่ไกล และมี Checkpoint ที่เคยไปอยู่ใกล้เป้าหมายกว่ามาก: แนะนำให้เดินทางด่วน */
  private suggestFastTravel(w: WaypointTarget, delay = 4200) {
    const p = this.player.pos;
    const far = Math.hypot(w.x - p.x, w.z - p.z);
    if (far < 90) return;
    const cp = CHECKPOINTS.filter((c) => !this.canFastTravel(c.id))
      .sort((a, b) => Math.hypot(a.x - w.x, a.z - w.z) - Math.hypot(b.x - w.x, b.z - w.z))[0];
    if (!cp || Math.hypot(cp.x - w.x, cp.z - w.z) > far - 60) return;
    setTimeout(() => this.aqua.say(`ไกลหน่อยนะ! เปิดแผนที่ (M) กด ⚡ เดินทางด่วน ไป "${cp.name}" จะใกล้เป้าหมายกว่าเยอะเลย`, 8), delay);
  }

  /** เดินทางด่วนได้หรือไม่ (null = ได้, ข้อความ = เหตุผลที่ไม่ได้) */
  canFastTravel(id: string): string | null {
    const cp = CHECKPOINTS.find((c) => c.id === id);
    if (!cp) return 'ไม่พบ Checkpoint นี้';
    const d = this.state.data;
    if (!d.unlockedZones.includes(cp.zone)) return 'พื้นที่นี้ยังไม่เปิด';
    if (!d.visitedCheckpoints.includes(id)) return 'ต้องเดินไปถึง Checkpoint นี้ก่อนหนึ่งครั้ง';
    if (this.cine || this.zoneLoading || this.respawning) return 'ตอนนี้ยังเดินทางไม่ได้';
    if (Math.hypot(cp.x - this.player.pos.x, cp.z - this.player.pos.z) < 10) return 'เธออยู่ที่นี่แล้ว';
    return null;
  }

  /** เดินทางด่วนไป Checkpoint ที่เคยไปแล้ว (ไม่เปลี่ยนความคืบหน้าภารกิจ) */
  fastTravel(id: string) {
    if (this.canFastTravel(id)) return;
    const cp = CHECKPOINTS.find((c) => c.id === id)!;
    this.state.data.checkpoint = id;
    this.audio.play('checkpoint');
    this.respawn(`⚡ เดินทางด่วนมาถึง ${cp.name} แล้ว`);
    setTimeout(() => this.saveGame('travel'), 500);
  }

  private openAtlas() {
    openWorldAtlas({
      art: this.hud.staticMapCanvas,
      fog: () => this.fogLayer(),
      data: () => this.mapData(),
      zoneName: () => this.zones.zoneAt(this.player.pos.x, this.player.pos.z).nameTh,
      objective: () => { const q = this.quests.tracked(); const o = q ? this.quests.currentObjective(q) : null; return q && o ? { quest: q.kind === 'main' ? `Quest ${String(q.number).padStart(2, '0')}: ${q.titleTh}` : `ภารกิจเสริม: ${q.titleTh}`, text: o.text } : null; },
      objectiveTextAt: (x, z) => this.quests.objectiveSpots().find((s) => Math.hypot(s.x - x, s.z - z) < 0.5)?.text ?? null,
      questState: (id) => this.quests.rt(id).state,
      landmarkInfo: (id) => landmarkInfo(id),
      canFastTravel: (id) => this.canFastTravel(id),
      fastTravel: (id) => this.fastTravel(id),
      setWaypoint: (t) => this.setWaypoint(t),
      questWaypoint: () => this.questWaypoint(),
      setFog: (on) => { this.settings.mapFog = on; SaveManager.saveSettings(this.settings); },
    });
  }

  /* ---------------------------- ลูปหลัก ---------------------------- */
  private handleKeys() {
    const i = this.input;
    if (cinematicOpen()) {
      if (i.wasPressed('Escape') || i.wasPressed('Enter') || i.wasPressed('Space')) skipCinematic();
      return;
    }
    if (i.wasPressed('Escape')) {
      if (this.dialogue.open) this.dialogue.close();
      else if (!closeTopModal()) this.openPause();
      return;
    }
    if (this.dialogue.open) {
      if (i.wasPressed('KeyE') || i.wasPressed('Space') || i.wasPressed('Enter')) this.dialogue.advance();
      return;
    }
    if (anyModalOpen()) {
      if (i.wasPressed('KeyM') || i.wasPressed('KeyI') || i.wasPressed('KeyJ') || i.wasPressed('KeyB')) closeTopModal();
      return;
    }
    if (i.wasPressed('KeyE')) this.triggerInteract();
    if (i.wasPressed('Tab') && this.inter.cycle()) this.audio.play('ui');
    if (i.wasPressed('KeyF')) this.useSelected();
    if (i.wasPressed('KeyM')) this.onHudButton('map');
    if (i.wasPressed('KeyI')) this.onHudButton('inv');
    if (i.wasPressed('KeyJ') || i.wasPressed('KeyQ')) this.onHudButton('quest');
    if (i.wasPressed('KeyB')) this.onHudButton('shop');
    if (i.wasPressed('KeyH')) this.onHudButton('hint');
    for (let n = 1; n <= 6; n++) if (i.wasPressed(`Digit${n}`)) this.selectSlot(n - 1);
    if (i.wheel) this.cam.zoom(i.wheel);
    if (i.wasPressed('KeyV')) this.hud.toast(this.cam.toggleWide() ? '🔭 กล้องมุมกว้าง (กด V อีกครั้งเพื่อกลับ)' : '🎥 กล้องมุมปกติ', 'info');
  }

  /** ตัวนับ FPS (เปิดในหน้าตั้งค่า) */
  private fpsEl: HTMLElement | null = null;
  private fpsFrames = 0;
  private fpsT0 = 0;
  private updateFps() {
    if (!this.settings.showFps) { if (this.fpsEl) { this.fpsEl.remove(); this.fpsEl = null; } return; }
    if (!this.fpsEl) { this.fpsEl = el('div', 'fps-meter', '-- FPS'); uiRoot().appendChild(this.fpsEl); this.fpsT0 = performance.now(); this.fpsFrames = 0; }
    this.fpsFrames++;
    const now = performance.now();
    if (now - this.fpsT0 >= 1000) {
      const fps = (this.fpsFrames * 1000) / (now - this.fpsT0);
      this.fpsEl.textContent = `${fps.toFixed(0)} FPS • ${this.settings.graphics}`;
      this.fpsT0 = now; this.fpsFrames = 0;
    }
  }

  private frame() {
    this.updateFps();
    this.clock.update();
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;
    const t = this.elapsed;

    if (this.mode === 'playing' && this.cine) {
      this.updateEnding(dt);
    } else if (this.mode === 'playing') {
      this.handleKeys();
      const blocked = this.dialogue.open || anyModalOpen() || cinematicOpen() || this.respawning || this.zoneLoading;
      if (!blocked) {
        this.cam.rotate(this.input.lookDX, this.input.lookDY);
        this.state.data.playTime += dt;
      }
      analytics.tick(dt); // นับเวลาในมินิเกม/บทสนทนาด้วย (หน้าต่างถูกซ่อน = ไม่นับ)
      this.player.update(dt, this.cam.yaw, !blocked);
      this.cam.baseFov = this.world.baseFov;
      this.cam.setRunAmount((Math.hypot(this.player.vel.x, this.player.vel.z) - 5.5) / 3.5);
      this.cam.update(dt, this.player.pos);
      this.zones.update(this.player.pos.x, this.player.pos.z, dt);
      // ข้ามเขตโซน → หน้าโหลด แล้วแสดงโซนใหม่แบบความละเอียดเต็ม (โซนอื่นเป็นความละเอียดต่ำ)
      if (!this.zoneLoading) { const z = this.zones.zoneFor(this.player.pos.x, this.player.pos.z); if (z !== this.zones.current) void this.enterZone(z); }
      this.checkLockedZone(dt);
      this.checkpoints.update(dt, this.player.pos);
      this.collectibles.update(dt, this.player.pos);
      this.discovery.update(dt, this.player.pos.x, this.player.pos.z, (id) => this.state.data.unlockedZones.includes(id));
      this.waypoint.update(dt, this.player.pos, t);
      const near = blocked ? null : this.inter.update(this.player.pos);
      this.aqua.update(dt, this.player.pos, this.player.facing, this.world.camera);
      this.hud.update(this.hudData(near?.label() ?? null));
    } else {
      // ฉากหลังเมนู: กล้องหมุนรอบหุบเขา
      this.menuAngle += dt * 0.05;
      const c = this.world.camera;
      c.position.set(MENU_FOCUS.x - 5 + Math.cos(this.menuAngle) * 70, 30, MENU_FOCUS.z + 15 + Math.sin(this.menuAngle) * 55);
      c.lookAt(MENU_FOCUS);
      this.player.character.update(dt, { speed: 0, vy: 0, grounded: true, turnRate: 0 });
    }
    this.npcs.update(dt, this.player.pos, this.world.camera.position);
    this.water.update(dt);
    for (const a of this.animators) a(dt, t);
    this.world.followSun(this.cine ? this.cineFocus : this.mode === 'playing' ? this.player.pos : MENU_FOCUS);
    this.world.update(dt);

    // เสียงแวดล้อม
    const p = this.player.pos;
    // V3: เสียงแวดล้อมคำนวณจากพิกัดเดิมของโซนที่ผู้เล่นอยู่ + แม่น้ำ/ลำธารของเกาะ
    const lp = worldToLegacy(p.x, p.z);
    const wr = worldRiverDistance(p.x, p.z);
    const dRiver = Math.min(lp.zone.id === 'A' ? distToPolyline(lp.x, lp.z, RIVER_PATH) : 999, lp.zone.id === 'B' && lp.x > 0 && lp.x < 112 ? Math.abs(lp.z) : 999, Math.max(0, wr.d - wr.hw));
    const dPump = lp.zone.id === 'B' || lp.zone.id === 'C' ? Math.hypot(lp.x - 105, lp.z - 14) : 999;
    const pumpOn = this.state.flag('pump_running');
    this.audio.update(dt, 1 - clamp(dRiver / 30, 0, 1), pumpOn ? 1 - clamp(dPump / 45, 0, 1) : 0, lp.zone.id === 'A' ? 1 : 0.5, this.mode !== 'playing');

    if (!cinematicOpen()) this.world.render(); // ระหว่างคัตซีนจอถูกวิดีโอบังทั้งหมด: พักการเรนเดอร์ 3D ให้เครื่องเบาลง
    this.input.endFrame();
  }

  private lockedMsgCd = 0;
  /** เดินชนเขตโซนที่ยังไม่ปลดล็อก: Aqua บอกว่าต้องทำภารกิจใดก่อน (ไม่ใช้รั้วสี่เหลี่ยมล้อมโซน) */
  private checkLockedZone(dt: number) {
    this.lockedMsgCd -= dt;
    if (this.lockedMsgCd > 0) return;
    const p = this.player.pos, f = this.player.facing;
    const z = this.zones.lockedAt(p.x + Math.sin(f) * 1.2, p.z + Math.cos(f) * 1.2);
    if (!z || Math.hypot(this.player.vel.x, this.player.vel.z) > 0.5) return;
    const need = ZONE_UNLOCK_QUEST as Record<string, string | null>;
    this.aqua.say(`พื้นที่ ${z.nameTh} ยังไม่เปิดนะ${need[z.id] ? ` ทำภารกิจ "${need[z.id]}" ให้สำเร็จก่อน` : ''} แล้วค่อยกลับมาสำรวจกัน`, 5);
    this.lockedMsgCd = 9;
  }

  private hudData(prompt: string | null): HUDData {
    const q = this.quests.tracked();
    const lv = this.prog.level;
    const next = this.prog.nextLevel;
    const rt = q ? this.quests.rt(q.id) : null;
    return {
      level: lv.level, levelTitle: lv.title, levelTitleTh: lv.titleTh, xp: this.prog.xp, nextXp: next?.xp ?? null, progress: this.prog.levelProgress, coins: this.prog.coins,
      quest: q,
      objectives: q ? q.objectives.map((o) => ({ text: o.text, cur: this.quests.objectiveProgress(q, o), max: o.count ?? 1, done: this.quests.objectiveDone(q, o), isReturn: o.type === 'return' })) : [],
      questReady: rt?.state === 'ready',
      hotbar: this.inv.hotbar(),
      selected: Math.min(this.inv.selected, Math.max(0, this.inv.hotbar().length - 1)),
      prompt,
      promptAlt: prompt ? Math.max(0, this.inter.candidates.length - 1) : 0,
      wq: this.wq.stageAt(this.player.pos.x, this.player.pos.z),
      zoneName: this.zones.zoneAt(this.player.pos.x, this.player.pos.z).nameTh.split(/[:：]/)[0],
      map: this.mapData(),
      nav: this.waypoint.target ? { label: this.waypoint.target.label, dist: this.waypoint.distanceFrom(this.player.pos), arrived: this.waypoint.arrived } : null,
    };
  }
}
