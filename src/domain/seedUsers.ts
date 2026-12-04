import type { SeedUser } from './auth';

/** Perfil inicial (versão pessoal): só o hash da senha temporária; a troca é obrigatória no primeiro acesso. */
export const SEED_USERS: SeedUser[] = [
  {
    "id": "danih",
    "name": "Daniel",
    "role": "admin",
    "salt": "c9J/DMcyVif9FN73C/inMg==",
    "hash": "j4Z941MRS5xnNW5JkvI2fACiw1CSgpMgMPcFtO19j4w="
  }
];
