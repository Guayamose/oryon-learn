/*
  Corpus de juguete de m12-l14, escrito para la lección: 18 frases de cuatro temas (astronomía, cocina, fútbol y
  finanzas) y 4 frases que mezclan dos temas. No es un conjunto de datos real: sirve para ver qué hace NMF con TF-IDF.
  `theme` es el tema con el que se escribió cada frase (solo para colorear; NMF no lo ve).
*/
export interface Doc {
  text: string;
  theme: string;
}

export const THEMES = ['astronomía', 'cocina', 'fútbol', 'finanzas'];

export const DOCS: Doc[] = [
  { theme: 'astronomía', text: 'El telescopio espacial observa una galaxia lejana y mide la luz de sus estrellas más antiguas.' },
  { theme: 'astronomía', text: 'Los astrónomos calculan la órbita del planeta a partir de la luz que bloquea al pasar delante de su estrella.' },
  { theme: 'astronomía', text: 'Una galaxia espiral contiene miles de millones de estrellas que giran en órbita alrededor de su centro.' },
  { theme: 'astronomía', text: 'Con un telescopio pequeño se ven los anillos del planeta Saturno y las lunas que siguen su órbita.' },
  { theme: 'astronomía', text: 'La luz de una estrella tarda años en llegar al telescopio, así que vemos la galaxia como era en el pasado.' },
  { theme: 'cocina', text: 'Para la receta mezcla la harina con aceite de oliva, una pizca de sal y agua templada antes del horno.' },
  { theme: 'cocina', text: 'La salsa de tomate se cocina a fuego lento con aceite, ajo, cebolla y una pizca de sal.' },
  { theme: 'cocina', text: 'Precalienta el horno, extiende la masa de harina y cubre la pizza con salsa de tomate y queso.' },
  { theme: 'cocina', text: 'Una buena receta de pan solo necesita harina, agua, sal, levadura y un horno muy caliente.' },
  { theme: 'cocina', text: 'Sofríe el ajo en aceite, añade el tomate triturado y deja reducir la salsa; esta receta admite albahaca.' },
  { theme: 'fútbol', text: 'El equipo ganó el partido con un gol del delantero en el último minuto de la liga.' },
  { theme: 'fútbol', text: 'El entrenador cambió a tres jugadores en la segunda parte y el equipo empató el partido.' },
  { theme: 'fútbol', text: 'El jugador marcó su décimo gol de la liga y el entrenador lo elogió tras el partido.' },
  { theme: 'fútbol', text: 'La liga se decide en el último partido: el equipo local necesita un gol para ser campeón.' },
  { theme: 'finanzas', text: 'El banco central sube el tipo de interés para frenar la inflación y la bolsa cae.' },
  { theme: 'finanzas', text: 'Los inversores venden acciones cuando la inflación sube y el banco encarece el interés de los préstamos.' },
  { theme: 'finanzas', text: 'Una inversión diversificada en acciones y bonos reduce el riesgo cuando la bolsa cae.' },
  { theme: 'finanzas', text: 'El precio de las acciones del banco subió en bolsa tras anunciar beneficios por el interés.' },
  { theme: 'fútbol + finanzas', text: 'El club de fútbol sale a bolsa: los inversores compran acciones del equipo para pagar a sus jugadores.' },
  { theme: 'cocina + finanzas', text: 'La inflación dispara el precio del aceite de oliva, de la harina y del tomate en el mercado.' },
  { theme: 'astronomía + cocina', text: 'Los astronautas de la estación en órbita preparan una receta de pan con harina y un horno especial.' },
  { theme: 'fútbol + finanzas', text: 'El fichaje del jugador costó una inversión enorme que el banco del club financió con interés.' },
];

export const STOP = new Set(
  'el la los las un una unos unas de del al a en y o que se su sus con por para como más muy lo le les es son era fue ha han tras así antes cuando sobre entre sin ya pero también esta este esto ese esa solo deja vemos ven'.split(
    ' ',
  ),
);
