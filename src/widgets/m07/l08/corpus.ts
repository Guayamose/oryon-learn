/*
  Textos de m07-l08. Todos son originales, escritos para la lección (ninguno se ha copiado de una obra),
  salvo que se indique lo contrario.

  - CORPUS_ES: unos 5 KB de prosa en español con los que se entrena el modelo de contexto del juego de Shannon.
    Las frases del juego NO aparecen en él.
  - LANG_TEXTS: un párrafo de unos 1000 bytes por idioma para la matriz NCD. El español es el comienzo de CORPUS_ES.
*/

export const CORPUS_ES = `Cuando llega el otoño, la ciudad cambia de ritmo. Las tardes se acortan, los parques se llenan de hojas secas y en las calles del centro vuelve a oler a castañas asadas. Los niños regresan al colegio con mochilas nuevas y los adultos se quejan del tráfico, que parece crecer cada año un poco más. En los mercados aparecen las primeras setas, las granadas y los membrillos, y los vendedores anuncian a voces el precio de la fruta de temporada.

Mi abuela decía que para cocinar bien hacen falta tres cosas: paciencia, buenos ingredientes y alguien con quien compartir la mesa. Su cocido tardaba toda la mañana en estar listo. Ponía los garbanzos en remojo la noche anterior, y al día siguiente los cocía a fuego lento con un trozo de tocino, una punta de jamón, chorizo, morcilla, zanahorias y un repollo entero. Primero se servía la sopa, después los garbanzos con la verdura y por último la carne. Nadie se levantaba de la mesa antes de las cinco de la tarde.

La ciencia avanza a base de preguntas pequeñas. Un investigador observa algo que no encaja, propone una explicación y diseña un experimento para comprobarla. Si los datos contradicen la hipótesis, hay que descartarla o corregirla, aunque fuera la idea favorita de todo el laboratorio. Ese proceso es lento y a menudo frustrante, pero es la única manera que conocemos de distinguir lo que sabemos de lo que solo creemos saber. Por eso los resultados se publican con todos sus detalles: para que otros puedan repetir las medidas y encontrar los errores.

El tren salió de la estación con veinte minutos de retraso. En el vagón había una familia con dos niños pequeños, un estudiante que repasaba sus apuntes, una señora mayor que hacía punto y un hombre de traje que hablaba por teléfono sin parar. Por la ventana pasaban campos de trigo, pueblos blancos y molinos de viento. Al cabo de una hora el revisor anunció que el tren se detendría en la siguiente parada por una avería en la vía, y todos los pasajeros suspiraron a la vez.

Los ríos de la península tienen caudales muy irregulares. En primavera bajan llenos por el deshielo y las lluvias, y en verano algunos casi desaparecen. Para aprovechar el agua se construyeron embalses durante buena parte del siglo pasado, y hoy muchos pueblos dependen de ellos para el riego y el consumo. Cuando hay sequía, los pantanos dejan ver las ruinas de las casas y las iglesias que quedaron bajo el agua, y la gente se acerca a mirarlas como quien visita un recuerdo.

Aprender un idioma nuevo exige constancia. Al principio todo cuesta: la pronunciación, los verbos irregulares, las preposiciones que nunca coinciden con las de la lengua materna. Con el tiempo, sin embargo, el oído se acostumbra y las palabras empiezan a llegar solas. Los profesores recomiendan leer mucho, escuchar la radio y, sobre todo, perder el miedo a equivocarse, porque nadie aprende a hablar sin cometer errores delante de los demás.

El mercado de abastos abre a las siete de la mañana. A esa hora ya están montados los puestos de pescado, con las cajas de hielo, las sardinas, los boquerones y las merluzas brillantes. Más allá están las carnicerías, las fruterías y una pequeña tienda de especias donde se vende azafrán, pimentón de la Vera y canela en rama. Los clientes más madrugadores son los cocineros de los restaurantes del barrio, que conocen a cada vendedor por su nombre.

Durante siglos, los navegantes se orientaron por las estrellas. Medían la altura de la estrella polar sobre el horizonte para saber su latitud, pero calcular la longitud era mucho más difícil, porque exigía conocer la hora exacta en el puerto de salida. El problema no se resolvió hasta que se construyeron relojes capaces de mantener la hora durante semanas en el mar, a pesar del oleaje, la humedad y los cambios de temperatura.

En la biblioteca del barrio hay un club de lectura que se reúne el primer jueves de cada mes. Este año han leído novelas policiacas, libros de viajes y un par de ensayos sobre historia. Las discusiones suelen alargarse más de lo previsto, y la bibliotecaria tiene que recordarles que el edificio cierra a las nueve. Lo mejor del club, dicen sus miembros, no son los libros, sino las conversaciones que provocan.

Un buen programa se escribe para que lo lean personas, no solo máquinas. Los nombres de las variables deben decir lo que contienen, las funciones deben hacer una sola cosa y los comentarios deben explicar por qué se ha tomado una decisión, no repetir lo que ya dice el código. Cuando un error aparece en producción, la diferencia entre un código claro y uno confuso puede ser la diferencia entre una hora de trabajo y una semana entera.

El verano en la costa tiene sus propias costumbres. Por la mañana se va a la playa temprano, antes de que el sol queme demasiado; a mediodía se come pescado en algún chiringuito y después se duerme la siesta con las persianas bajadas. Por la noche las plazas se llenan de gente que pasea, toma un helado o escucha a los músicos callejeros, y los niños juegan hasta muy tarde sin que nadie les mande a la cama.`;

/** Frases del juego de Shannon (no aparecen en CORPUS_ES). */
export const PHRASES: { id: string; label: string; text: string }[] = [
  { id: 'reunion', label: 'Una frase corriente', text: 'la reunión de mañana se ha retrasado hasta las cinco y media' },
  { id: 'refran', label: 'Un refrán', text: 'más vale pájaro en mano que ciento volando' },
  { id: 'quijote', label: 'Un comienzo célebre', text: 'en un lugar de la mancha de cuyo nombre no quiero acordarme' },
  { id: 'modelos', label: 'Una frase técnica', text: 'los modelos de lenguaje aprenden a predecir la siguiente palabra' },
  { id: 'tren', label: 'Un aviso', text: 'el tren con destino a sevilla saldrá con diez minutos de retraso' },
];

/** Un párrafo por idioma para la matriz NCD (unos 1000 bytes cada uno). */
export const LANG_TEXTS: { id: string; label: string; family: string; text: string }[] = [
  {
    id: 'es',
    label: 'español',
    family: 'romance',
    text: CORPUS_ES.slice(0, CORPUS_ES.indexOf('La ciencia')).replace(/\n\n/g, ' ') + 'La ciencia avanza a base de preguntas pequeñas, y cada respuesta abre otras.',
  },
  {
    id: 'pt',
    label: 'portugués',
    family: 'romance',
    text: `Quando chega o outono, a cidade muda de ritmo. As tardes ficam mais curtas, os jardins enchem-se de folhas secas e nas ruas do centro volta a cheirar a castanhas assadas. As crianças regressam à escola com mochilas novas e os adultos queixam-se do trânsito, que parece crescer um pouco mais todos os anos. Nos mercados aparecem os primeiros cogumelos, as romãs e os marmelos, e os vendedores anunciam em voz alta o preço da fruta da época. A minha avó dizia que para cozinhar bem são precisas três coisas: paciência, bons ingredientes e alguém com quem partilhar a mesa. O cozido dela demorava a manhã inteira. Punha o grão de molho na noite anterior e no dia seguinte cozia-o em lume brando com um pedaço de toucinho, chouriço, morcela, cenouras e uma couve inteira. Primeiro servia-se a sopa, depois o grão com os legumes e por fim a carne. Ninguém se levantava da mesa antes das cinco da tarde. A ciência avança à custa de perguntas pequenas, e cada resposta abre outras.`,
  },
  {
    id: 'it',
    label: 'italiano',
    family: 'romance',
    text: `Quando arriva l'autunno, la città cambia ritmo. I pomeriggi si accorciano, i parchi si riempiono di foglie secche e nelle strade del centro torna il profumo delle castagne arrostite. I bambini tornano a scuola con zaini nuovi e gli adulti si lamentano del traffico, che sembra crescere ogni anno un po' di più. Nei mercati compaiono i primi funghi, le melagrane e le mele cotogne, e i venditori annunciano a gran voce il prezzo della frutta di stagione. Mia nonna diceva che per cucinare bene servono tre cose: pazienza, buoni ingredienti e qualcuno con cui condividere la tavola. Il suo bollito richiedeva tutta la mattina. Metteva i ceci in ammollo la sera prima e il giorno dopo li cuoceva a fuoco lento con un pezzo di lardo, salsiccia, carote e un cavolo intero. Prima si serviva il brodo, poi i ceci con le verdure e infine la carne. Nessuno si alzava da tavola prima delle cinque del pomeriggio. La scienza avanza grazie a domande piccole, e ogni risposta ne apre altre.`,
  },
  {
    id: 'fr',
    label: 'francés',
    family: 'romance',
    text: `Quand l'automne arrive, la ville change de rythme. Les après-midi raccourcissent, les parcs se remplissent de feuilles mortes et dans les rues du centre on sent de nouveau l'odeur des marrons grillés. Les enfants retournent à l'école avec des cartables neufs et les adultes se plaignent de la circulation, qui semble augmenter un peu plus chaque année. Sur les marchés apparaissent les premiers champignons, les grenades et les coings, et les marchands annoncent à voix haute le prix des fruits de saison. Ma grand-mère disait que pour bien cuisiner il faut trois choses : de la patience, de bons ingrédients et quelqu'un avec qui partager la table. Son pot-au-feu demandait toute la matinée. Elle faisait tremper les pois chiches la veille et le lendemain elle les cuisait à feu doux avec un morceau de lard, des saucisses, des carottes et un chou entier. On servait d'abord le bouillon, puis les légumes et enfin la viande. Personne ne quittait la table avant cinq heures. La science avance grâce à de petites questions.`,
  },
  {
    id: 'en',
    label: 'inglés',
    family: 'germánica',
    text: `When autumn arrives, the city changes its rhythm. The afternoons grow shorter, the parks fill with dry leaves and the streets of the centre smell of roasted chestnuts again. Children go back to school with new backpacks and adults complain about the traffic, which seems to grow a little more every year. The first mushrooms, pomegranates and quinces appear in the markets, and the sellers shout out the price of the seasonal fruit. My grandmother used to say that cooking well takes three things: patience, good ingredients and someone to share the table with. Her stew took the whole morning. She soaked the chickpeas the night before and the next day she cooked them over a low heat with a piece of bacon, sausages, carrots and a whole cabbage. First came the soup, then the chickpeas with the vegetables and finally the meat. Nobody left the table before five in the afternoon. Science moves forward through small questions, and every answer opens new ones, which is why results are published with all their details.`,
  },
  {
    id: 'de',
    label: 'alemán',
    family: 'germánica',
    text: `Wenn der Herbst kommt, ändert die Stadt ihren Rhythmus. Die Nachmittage werden kürzer, die Parks füllen sich mit trockenem Laub und in den Straßen der Innenstadt riecht es wieder nach gerösteten Kastanien. Die Kinder gehen mit neuen Rucksäcken zurück in die Schule und die Erwachsenen klagen über den Verkehr, der jedes Jahr ein wenig zuzunehmen scheint. Auf den Märkten erscheinen die ersten Pilze, Granatäpfel und Quitten, und die Verkäufer rufen laut den Preis des Obstes der Saison aus. Meine Großmutter sagte immer, dass man zum guten Kochen drei Dinge braucht: Geduld, gute Zutaten und jemanden, mit dem man den Tisch teilen kann. Ihr Eintopf brauchte den ganzen Vormittag. Sie weichte die Kichererbsen am Vorabend ein und kochte sie am nächsten Tag bei schwacher Hitze mit einem Stück Speck, Würsten, Karotten und einem ganzen Kohl. Zuerst gab es die Suppe, dann die Kichererbsen mit dem Gemüse und zuletzt das Fleisch. Niemand stand vor fünf Uhr vom Tisch auf.`,
  },
];
