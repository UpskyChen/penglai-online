import Phaser from "phaser";
import { gameHeight, gameWidth } from "./game/constants";
import { AnpingScene } from "./scenes/AnpingScene";
import { HuweiScene } from "./scenes/HuweiScene";
import { LukangScene } from "./scenes/LukangScene";
import { DadaochengScene } from "./scenes/DadaochengScene";
import { MongaScene } from "./scenes/MongaScene";
import "./styles.css";

const root = document.querySelector<HTMLElement>("#app");
export let game: Phaser.Game | undefined;

if (!root) {
  throw new Error("Missing #app root.");
}

/**
 * The standalone levels: the first one listed starts. `?level=huwei` jumps to 滬尾, `?level=lukang` to 鹿港,
 * `?level=dadaocheng` to 大稻埕 and `?level=monga` to 艋舺; each level keeps `?level=` up to date as you travel.
 */
function soloScenes(level: string | null) {
  if (level === "huwei") return [HuweiScene, AnpingScene, LukangScene, DadaochengScene, MongaScene];
  if (level === "lukang") return [LukangScene, AnpingScene, HuweiScene, DadaochengScene, MongaScene];
  if (level === "dadaocheng") return [DadaochengScene, AnpingScene, HuweiScene, LukangScene, MongaScene];
  if (level === "monga") return [MongaScene, AnpingScene, HuweiScene, LukangScene, DadaochengScene];
  return [AnpingScene, HuweiScene, LukangScene, DadaochengScene, MongaScene];
}

const hideLoading = () => document.getElementById("boot-loading")?.remove();

async function boot(mount: HTMLElement) {
  const params = new URLSearchParams(window.location.search);
  // The multiplayer scene and the admin page are only in builds that have a server (see __ONLINE_ENTRY__ in
  // vite.config). They load on demand, so the standalone levels don't download them. Elsewhere ?online and
  // ?admin are ignored and the standalone levels start.
  if (__ONLINE_ENTRY__ && params.has("admin")) {
    const { mountAdminDashboard } = await import("./adminDashboard");
    mountAdminDashboard(mount);
    hideLoading();
    return;
  }
  const online = __ONLINE_ENTRY__ && params.has("online");
  const scene = online ? (await import("./scenes/GameScene")).GameScene : soloScenes(params.get("level"));
  if (online) document.title = "蓬萊異聞錄 Online";
  game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: mount,
    width: gameWidth,
    height: gameHeight,
    render: {
      pixelArt: false,
      antialias: true,
      antialiasGL: true,
      roundPixels: true
    },
    physics: {
      default: "arcade",
      arcade: {
        gravity: { x: 0, y: 980 },
        debug: false
      }
    },
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      autoRound: true
    },
    scene
  });
  // The standalone levels remove the loading screen once their art is in; the multiplayer scene draws its own.
  if (online) game.events.once(Phaser.Core.Events.READY, hideLoading);
}

void boot(root);
