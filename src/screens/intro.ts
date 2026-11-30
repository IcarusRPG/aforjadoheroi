import { ASSETS, src } from '../core/assets';
import type { Tela } from '../core/telas';
import { irParaInicio } from './conta';
import { telaVideo } from '../core/video';

/** Vídeo de abertura (apresentação de Icarus). Termina ou é pulado → tela de entrada (ou o menu, com sessão). */
export function telaIntro(params?: unknown): Tela {
  const video = (params as { video?: HTMLVideoElement } | undefined)?.video ?? src(ASSETS.videoIntro);
  const irMenu = () => irParaInicio();
  return telaVideo({ video, aoTerminar: irMenu, aoFalhar: irMenu });
}
