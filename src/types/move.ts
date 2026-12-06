export type MoveDamageClass = 'physical' | 'special' | 'status' | string;

/** 숫자 또는 포챔스/기본 분기 값 */
export type MoveStatVariant = {
  default: number | null;
  pochams: number | null;
};

export type MoveStatValue = number | null | MoveStatVariant;

export type MoveDbEntry = {
  id: number;
  englishName: string;
  koreanName: string;
  description: string;
  /** 포챔스 ON일 때 대체 설명 (없으면 description 사용) */
  descriptionPochams?: string;
  type: string;
  damage_class: MoveDamageClass;
  power: MoveStatValue;
  accuracy: MoveStatValue;
  /** 추가효과 확률 (예: 스톤샤워 풀죽음) */
  effectChance?: MoveStatValue;
  pp: MoveStatValue;
};

export type MovesDb = Record<string, MoveDbEntry>;
