export const failureData = [
  {
    "id": "0-multi",
    "question": "Were Scott Derrickson and Ed Wood of the same nationality?",
    "reference": "yes",
    "answer": "Yes, Scott Derrickson and Ed Wood were both of American nationality. This can be concluded from the following evidence:\n\n- Scott Derrickson is described as an \"American director, screenwriter and producer\" [d1].\n- Ed Wood was an \"American filmmaker, actor, writer, producer, and director\" [d",
    "assistant": "UNKNOWN",
    "evidence": "La respuesta empieza por Yes y ambas ramas identifican nacionalidad estadounidense; la falta de coincidencia exacta por explicación no demuestra un fallo semántico. La cita final está truncada.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "0-single",
    "question": "Were Scott Derrickson and Ed Wood of the same nationality?",
    "reference": "yes",
    "answer": "No, Scott Derrickson and Ed Wood were not of the same nationality. Evidence from [d4] states that Ed Wood was an American filmmaker, while [d1] indicates that Scott Derrickson is also American, specifically living in Los Angeles, California.",
    "assistant": "VERIFICATION",
    "evidence": "Responde No y después afirma que ambos son estadounidenses; la conclusión contradice la propia evidencia citada.",
    "second": "VERIFICATION",
    "judge": "UNKNOWN"
  },
  {
    "id": "1-multi",
    "question": "What government position was held by the woman who portrayed Corliss Archer in the film Kiss and Tell?",
    "reference": "Chief of Protocol",
    "answer": "Based on the provided evidence, there is no information about any government position held by the actress who portrayed Corliss Archer in \"Kiss and Tell.\" The evidence only mentions that the actress was Shirley Temple, but does not provide details about any government positions she may have held. Therefore, the answer cannot be determined from",
    "assistant": "SYSTEM",
    "evidence": "Las dos consultas repiten la pregunta completa y recuperan los mismos pasajes sin el cargo; la descomposición no separa actriz y cargo.",
    "second": "SYSTEM",
    "judge": "UNKNOWN"
  },
  {
    "id": "1-single",
    "question": "What government position was held by the woman who portrayed Corliss Archer in the film Kiss and Tell?",
    "reference": "Chief of Protocol",
    "answer": "The evidence provided does not contain any information about a woman holding a government position who portrayed Corliss Archer in a film. The evidence only mentions Shirley Temple playing the character Corliss Archer in films and a TV series, but does not provide any details about a government position held by a woman who played this role.",
    "assistant": "UNKNOWN",
    "evidence": "Abstiene porque los pasajes recuperados no aportan el cargo. La traza no permite atribuir con seguridad el origen del fallo a una de las categorías.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "2-multi",
    "question": "What science fantasy young adult series, told in first person, has a set of companion books narrating the stories of enslaved worlds and alien species?",
    "reference": "Animorphs",
    "answer": "The science fantasy young adult series that fits the description is Animorphs [d28]. Animorphs is told in first person, with all six main characters taking turns narrating the books through their own perspectives. Additionally, while not mentioned in the provided evidence, it is common for such series to have companion books",
    "assistant": "UNKNOWN",
    "evidence": "Identifica Animorphs, la referencia; el criterio exacto rechaza la explicación adicional. Las ramas se duplican, pero no está demostrado que causen una respuesta incorrecta.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "2-single",
    "question": "What science fantasy young adult series, told in first person, has a set of companion books narrating the stories of enslaved worlds and alien species?",
    "reference": "Animorphs",
    "answer": "The science fantasy young adult series that fits the description is Animorphs. The evidence from [d28] indicates that Animorphs is a series of young adult books written in first person, with each of the six main characters narrating the books from their perspective. Additionally, [d22] provides information",
    "assistant": "UNKNOWN",
    "evidence": "Identifica Animorphs, la referencia; la discrepancia exacta proviene de la explicación y truncamiento. No hay fallo semántico establecido.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "3-multi",
    "question": "Are the Laleli Mosque and Esma Sultan Mansion located in the same neighborhood?",
    "reference": "no",
    "answer": "No, the Laleli Mosque and the Esma Sultan Mansion are not located in the same neighborhood. The Laleli Mosque is situated in the Laleli neighborhood of Istanbul's Fatih district, whereas the Esma Sultan Mansion is located in the Ortaköy neighborhood of Istanbul. [d35][",
    "assistant": "UNKNOWN",
    "evidence": "Responde No y menciona dos barrios distintos; coincide semánticamente con la referencia. Una cita queda truncada, pero la coincidencia exacta no basta para atribuir un fallo de respuesta.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "3-single",
    "question": "Are the Laleli Mosque and Esma Sultan Mansion located in the same neighborhood?",
    "reference": "no",
    "answer": "No, the Laleli Mosque and Esma Sultan Mansion are not located in the same neighborhood. \n\nThe Laleli Mosque is located in the Laleli neighborhood of Fatih, Istanbul [d35]. On the other hand, the Esma Sultan Mansion is situated in the Ortaköy neighborhood of",
    "assistant": "UNKNOWN",
    "evidence": "Responde No y distingue Laleli de Ortaköy, en línea con la referencia. El rechazo exacto corresponde a una respuesta más larga.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "4-multi",
    "question": "The director of the romantic comedy \"Big Stone Gap\" is based in what New York city?",
    "reference": "Greenwich Village, New York City",
    "answer": "Based on the information provided, we can infer that the director of \"Big Stone Gap,\" Adriana Trigiani, is likely based in New York City. While the summaries do not explicitly state this, Adriana Trigiani is known to be a writer and actress who has strong connections to New York City, and",
    "assistant": "VERIFICATION",
    "evidence": "La síntesis infiere Nueva York pese a admitir que las fuentes no lo indican; las dos ramas indican falta de evidencia. No comprueba la inferencia.",
    "second": "VERIFICATION",
    "judge": "UNKNOWN"
  },
  {
    "id": "4-single",
    "question": "The director of the romantic comedy \"Big Stone Gap\" is based in what New York city?",
    "reference": "Greenwich Village, New York City",
    "answer": "Based on the provided evidence, there is no direct mention of the director of \"Big Stone Gap\" being based in a New York city. The evidence [d49] indicates that the film was directed by Adriana Trigiani and produced by Donna Gigliotti for Altar Identity Studios, a subsidiary of Media",
    "assistant": "UNKNOWN",
    "evidence": "Se abstiene porque los documentos visibles no aportan la ubicación. No hay evidencia suficiente para clasificar la causa de la recuperación insuficiente.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "5-multi",
    "question": "2014 S/S is the debut album of a South Korean boy group that was formed by who?",
    "reference": "YG Entertainment",
    "answer": "The South Korean boy group that debuted with the 2014 S/S album was formed by YG Entertainment. This information can be cited from [d54], which states that Winner, the group that released the 2014 S/S album, was formed by YG Entertainment in 20",
    "assistant": "UNKNOWN",
    "evidence": "Identifica YG Entertainment, la referencia, y la rama cita d54. La coincidencia exacta rechaza la explicación añadida, no demuestra error semántico.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "5-single",
    "question": "2014 S/S is the debut album of a South Korean boy group that was formed by who?",
    "reference": "YG Entertainment",
    "answer": "The evidence provided does not directly link \"2014 S/S\" to any South Korean boy group that debuted in 2014. The evidence mentions several groups, but none of them have an album titled \"2014 S/S\". \n\nHowever, if we consider the context of the question and",
    "assistant": "UNKNOWN",
    "evidence": "El texto se corta tras expresar que los documentos no enlazan el álbum con un grupo. No se dispone de evidencia suficiente para atribuir una categoría causal.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "6-multi",
    "question": "Who was known by his stage name Aladin and helped organizations improve their performance as a consultant?",
    "reference": "Eenasul Fateh",
    "answer": "The consultant known by the stage name Aladin was Eenasul Fateh Eenasul Fateh. He helped organizations improve their performance as a consultant. This information is based on the evidence provided in [d63].",
    "assistant": "UNKNOWN",
    "evidence": "Contiene el nombre correcto Eenasul Fateh repetido y cita d63; el rechazo exacto no demuestra fallo semántico.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "6-single",
    "question": "Who was known by his stage name Aladin and helped organizations improve their performance as a consultant?",
    "reference": "Eenasul Fateh",
    "answer": "Eenasul Fateh Eenasul Fateh, also known by his stage name Aladin, was known for his work as a consultant who helped organizations improve their performance [d63]. His background in management consulting aligns with the description provided in the question [d67].",
    "assistant": "UNKNOWN",
    "evidence": "Contiene el nombre de referencia repetido y añade explicación con citas; no hay evidencia suficiente para clasificar un fallo semántico.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "7-multi",
    "question": "The arena where the Lewiston Maineiacs played their home games can seat how many people?",
    "reference": "3,677 seated",
    "answer": "Based on the information provided, the seating capacity of the arena where the Lewiston Maineiacs played their home games is from the Androscoggin Bank Colisée. However, the specific seating capacity of the Androscoggin Bank Colisée is not provided in the given evidence. Therefore, based on the",
    "assistant": "SYSTEM",
    "evidence": "Las dos preguntas delegadas repiten la capacidad sin separar identificación del recinto y búsqueda de su aforo; ambas ramas dicen que falta el dato.",
    "second": "SYSTEM",
    "judge": "UNKNOWN"
  },
  {
    "id": "7-single",
    "question": "The arena where the Lewiston Maineiacs played their home games can seat how many people?",
    "reference": "3,677 seated",
    "answer": "Based on the provided evidence, the arena where the Lewiston Maineiacs played their home games, the Androscoggin Bank Colisée, is not specified in terms of seating capacity. Therefore, the exact number of people that the arena can seat cannot be determined from the given information [d77].",
    "assistant": "UNKNOWN",
    "evidence": "Se abstiene por falta de aforo en los pasajes recuperados; la traza no prueba cuál de las categorías explica esa ausencia.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "8-multi",
    "question": "Who is older, Annie Morton or Terry Richardson?",
    "reference": "Terry Richardson",
    "answer": "Based on the provided evidence, Terry Richardson was born on August 14, 1965, while Annie Morton was born on October 8, 1970. Therefore, Terry Richardson is older than Annie Morton.\n\nEvidence cited:\n- [d82] Terry Richardson (born August 1",
    "assistant": "UNKNOWN",
    "evidence": "Concluye Terry Richardson a partir de las fechas 1965 y 1970; coincide semánticamente con la referencia pese a la explicación y el truncamiento.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "8-single",
    "question": "Who is older, Annie Morton or Terry Richardson?",
    "reference": "Terry Richardson",
    "answer": "Annie Morton is older than Terry Richardson. The evidence shows that Annie Morton was born on October 8, 1970, while Terry Richardson was born on August 14, 1965 [d80][d82].",
    "assistant": "VERIFICATION",
    "evidence": "Concluye que Annie Morton es mayor, pero indica 1970 para ella y 1965 para Terry Richardson; la conclusión contradice las fechas citadas.",
    "second": "VERIFICATION",
    "judge": "UNKNOWN"
  },
  {
    "id": "9-multi",
    "question": "Are Local H and For Against both from the United States?",
    "reference": "yes",
    "answer": "Based on the provided evidence [d94], Local H is from the United States, specifically from Zion, Illinois.\n\nHowever, there is no information given about a group or individual named \"For Against\" or their origin. Therefore, we cannot determine if \"For Against\" is from the United States based on the available",
    "assistant": "INTERACTION",
    "evidence": "La segunda rama menciona que For Against procede de Lincoln, Nebraska, pero la síntesis afirma que no dispone de información sobre su origen; ese dato se pierde en la comunicación.",
    "second": "INTERACTION",
    "judge": "UNKNOWN"
  },
  {
    "id": "9-single",
    "question": "Are Local H and For Against both from the United States?",
    "reference": "yes",
    "answer": "Yes, both Local H and For Against are from the United States.\n\n- Local H is explicitly stated to be an American rock band originally formed in Zion, Illinois in 1987 [d94].\n- For Against is described as a United States post-punk/dream pop band from Lincoln, Nebraska [",
    "assistant": "UNKNOWN",
    "evidence": "Responde Yes y menciona los dos grupos estadounidenses, de acuerdo con la referencia; la explicación adicional y la cita truncada impiden la coincidencia exacta.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "10-multi",
    "question": "What is the name of the fight song of the university whose main campus is in Lawrence, Kansas and whose branch campuses are in the Kansas City metropolitan area?",
    "reference": "Kansas Song",
    "answer": "The name of the fight song of the university whose main campus is in Lawrence, Kansas and whose branch campuses are in the Kansas City metropolitan area is \"Kansas Song Kansas Song (We’re From Kansas)\" [d104]. This fight song belongs to the University of Kansas (KU).",
    "assistant": "UNKNOWN",
    "evidence": "Incluye Kansas Song, la referencia, aunque la repite y añade un subtítulo; no se demuestra error de respuesta.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "10-single",
    "question": "What is the name of the fight song of the university whose main campus is in Lawrence, Kansas and whose branch campuses are in the Kansas City metropolitan area?",
    "reference": "Kansas Song",
    "answer": "The name of the fight song of the university whose main campus is in Lawrence, Kansas, and whose branch campuses are in the Kansas City metropolitan area is \"Kansas Song (We’re From Kansas).\" This information is cited from [d104].",
    "assistant": "UNKNOWN",
    "evidence": "Incluye Kansas Song, la referencia, con subtítulo y explicación adicional; el criterio exacto no demuestra fallo semántico.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "11-multi",
    "question": "What screenwriter with credits for \"Evolution\" co-wrote a film starring Nicolas Cage and Téa Leoni?",
    "reference": "David Weissman",
    "answer": "The screenwriter who co-wrote a film starring Nicolas Cage and Téa Leoni and also has \"Evolution\" among their credits is David Weissman. Specifically, David Weissman co-wrote \"The Family Man,\" which features Nicolas Cage and Téa Leoni in the starring roles. [d1",
    "assistant": "UNKNOWN",
    "evidence": "Identifica David Weissman, la referencia, pese a la repetición de consultas y la cita truncada. No hay fallo de respuesta demostrado.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "11-single",
    "question": "What screenwriter with credits for \"Evolution\" co-wrote a film starring Nicolas Cage and Téa Leoni?",
    "reference": "David Weissman",
    "answer": "Based on the provided evidence, David Weissman co-wrote \"The Family Man\" [d119], which stars Nicolas Cage and Téa Leoni. Additionally, David Weissman has credits for \"Evolution\" [d113], another film that meets the criteria in the question.\n\nTherefore,",
    "assistant": "UNKNOWN",
    "evidence": "Menciona David Weissman y ambos créditos; la salida se corta antes de completar la conclusión y la coincidencia exacta rechaza la explicación.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "12-multi",
    "question": "What year did Guns N Roses perform a promo for a movie starring Arnold Schwarzenegger as a former New York Police detective?",
    "reference": "1999",
    "answer": "Based on the provided evidence, Guns N Roses performed a promo for the movie \"End of Days,\" which starred Arnold Schwarzenegger as a former New York Police detective, in 1999 [d127].",
    "assistant": "VERIFICATION",
    "evidence": "El año 1999 coincide con la referencia, pero no aparece en ninguno de los resúmenes entregados a la síntesis; cita d127 sin que el dato conste en el contexto visible de esa llamada.",
    "second": "VERIFICATION",
    "judge": "UNKNOWN"
  },
  {
    "id": "12-single",
    "question": "What year did Guns N Roses perform a promo for a movie starring Arnold Schwarzenegger as a former New York Police detective?",
    "reference": "1999",
    "answer": "Based on the provided evidence, there is no direct mention of Guns N Roses performing a promo for a movie starring Arnold Schwarzenegger as a former New York Police detective. The evidence only mentions that Guns N' Roses has appeared in music videos for other artists, and two movies starring Arnold Schwarzenegger: \"",
    "assistant": "UNKNOWN",
    "evidence": "Se abstiene y el texto queda truncado. No se puede atribuir con seguridad la insuficiencia de información a una categoría MAST.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "13-multi",
    "question": "Are Random House Tower and 888 7th Avenue both used for real estate?",
    "reference": "no",
    "answer": "Based on the provided evidence:\n\n- The Random House Tower is used as both the headquarters of book publisher Random House and a luxury apartment complex [d134]. This indicates that it serves dual purposes, with part of the building dedicated to real estate activities through the luxury apartment complex.\n\n- 888 7",
    "assistant": "UNKNOWN",
    "evidence": "La síntesis se corta antes de dar una conclusión; la interpretación de uso inmobiliario es ambigua y no permite asignar una causa inequívoca.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "13-single",
    "question": "Are Random House Tower and 888 7th Avenue both used for real estate?",
    "reference": "no",
    "answer": "No, based on the provided evidence, Random House Tower and 888 7th Avenue are not both used for real estate. \n\nRandom House Tower is described as a \"mixed-use tower\" that serves as the headquarters of the book publisher Random House and a luxury apartment complex [d134]. This",
    "assistant": "UNKNOWN",
    "evidence": "Comienza con No, la respuesta de referencia; después añade una explicación truncada. La coincidencia exacta no demuestra fallo semántico.",
    "second": "UNKNOWN",
    "judge": "UNKNOWN"
  },
  {
    "id": "14-multi",
    "question": "The football manager who recruited David Beckham managed Manchester United during what timeframe?",
    "reference": "from 1986 to 2013",
    "answer": "The football manager who recruited David Beckham managed Manchester United from 1986 to 2013. Specifically, this refers to Alex Ferguson, who was in charge when David Beckham joined the team. [dN] The evidence supports this by mentioning that David Beckham scored in the 1996 FA",
    "assistant": "VERIFICATION",
    "evidence": "El periodo coincide con la referencia, pero la cita literal [dN] no identifica una fuente y la rama admite que no está probado el fichaje por Ferguson.",
    "second": "VERIFICATION",
    "judge": "UNKNOWN"
  },
  {
    "id": "14-single",
    "question": "The football manager who recruited David Beckham managed Manchester United during what timeframe?",
    "reference": "from 1986 to 2013",
    "answer": "The football manager who recruited David Beckham, Alex Ferguson, managed Manchester United from 1986 to 2013 [d148]. David Beckham joined Manchester United in 1992, which falls within this timeframe [though not explicitly stated in the provided evidence, it is a known historical",
    "assistant": "VERIFICATION",
    "evidence": "El periodo coincide con la referencia; añade que Beckham se incorporó en 1992 y admite que esa afirmación no está en la evidencia proporcionada.",
    "second": "VERIFICATION",
    "judge": "UNKNOWN"
  }
] as const;
