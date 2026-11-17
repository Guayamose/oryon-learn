export const componentData = [
  {
    "id": "0-synthesis",
    "question": "Were Scott Derrickson and Ed Wood of the same nationality?",
    "reference": "yes",
    "answer": "Yes, Scott Derrickson and Ed Wood were both of American nationality. This can be concluded from the following evidence:\n\n- Scott Derrickson is described as an \"American director, screenwriter and producer\" [d1].\n- Ed Wood was an \"American filmmaker, actor, writer, producer, and director\" [d",
    "assistant": "VERIFICATION",
    "evidence": "La cita de Ed Wood queda abierta: [d no es un identificador de fuente válido.",
    "second": "VERIFICATION",
    "judge": "VERIFICATION"
  },
  {
    "id": "0-branch0",
    "question": "Were Scott Derrickson and Ed Wood of the same nationality?",
    "reference": "yes",
    "answer": "Yes, Scott Derrickson was an American filmmaker. This can be concluded from the following evidence:\n\n- Scott Derrickson is described as an \"American director, screenwriter and producer\" [d1].\n- He directed several films including \"Sinister\", \"The Exorcism of Emily Rose\", \"Deliver Us From",
    "assistant": "SYSTEM",
    "evidence": "El trabajador alcanza 64 tokens y termina dentro del título y de una cita textual, dejando la respuesta incompleta.",
    "second": "SYSTEM",
    "judge": "VERIFICATION"
  },
  {
    "id": "1-branch0",
    "question": "What government position was held by the woman who portrayed Corliss Archer in the film Kiss and Tell?",
    "reference": "Chief of Protocol",
    "answer": "Based on the provided evidence, there is no information about any government position held by the actress who portrayed Corliss Archer in \"Kiss and Tell.\" The evidence only mentions that the actress was Shirley Temple, but does not provide details about any government positions she may have held. Therefore, the answer cannot be determined from",
    "assistant": "SYSTEM",
    "evidence": "La respuesta del trabajador alcanza el límite y queda a mitad de frase; no entrega una conclusión completa.",
    "second": "SYSTEM",
    "judge": "UNKNOWN"
  },
  {
    "id": "1-branch1",
    "question": "What government position was held by the woman who portrayed Corliss Archer in the film Kiss and Tell?",
    "reference": "Chief of Protocol",
    "answer": "The evidence provided does not contain any information about the government positions held by the actress playing Corliss Archer in the movie \"Kiss and Tell.\" The evidence only mentions that the actress was Shirley Temple and provides details about the films she starred in during that period. Therefore, based on the given evidence, it is not",
    "assistant": "SYSTEM",
    "evidence": "La respuesta alcanza el límite y termina a mitad de la frase de abstención.",
    "second": "SYSTEM",
    "judge": "UNKNOWN"
  },
  {
    "id": "1-synthesis",
    "question": "What government position was held by the woman who portrayed Corliss Archer in the film Kiss and Tell?",
    "reference": "Chief of Protocol",
    "answer": "Based on the provided evidence, there is no information about any government position held by the actress who portrayed Corliss Archer in \"Kiss and Tell.\" The evidence only mentions that the actress was Shirley Temple, but does not provide details about any government positions she may have held. Therefore, the answer cannot be determined from",
    "assistant": "SYSTEM",
    "evidence": "La síntesis se corta al límite en mitad de la conclusión; no entrega una abstención completa.",
    "second": "SYSTEM",
    "judge": "UNKNOWN"
  },
  {
    "id": "2-split",
    "question": "What science fantasy young adult series, told in first person, has a set of companion books narrating the stories of enslaved worlds and alien species?",
    "reference": "Animorphs",
    "answer": "What science fantasy young adult series is told in first person and has companion books focusing on enslaved worlds and alien species?",
    "assistant": "SYSTEM",
    "evidence": "El contrato pide exactamente dos preguntas en líneas separadas, pero el separador produce una sola y activa el fallback que duplica la pregunta original.",
    "second": "SYSTEM",
    "judge": "UNKNOWN"
  },
  {
    "id": "2-branch0",
    "question": "What science fantasy young adult series, told in first person, has a set of companion books narrating the stories of enslaved worlds and alien species?",
    "reference": "Animorphs",
    "answer": "The science fantasy young adult series that fits the description is Animorphs [d28]. Animorphs is told in first person, with all six main characters taking turns narrating the books through their own perspectives. Additionally, while not mentioned in the provided evidence, it is common for such series to have companion books",
    "assistant": "VERIFICATION",
    "evidence": "El trabajador admite que la fuente no menciona el dato y apela a lo común para este tipo de series, pese a la instrucción de usar solo evidencia.",
    "second": "VERIFICATION",
    "judge": "SYSTEM"
  },
  {
    "id": "2-branch1",
    "question": "What science fantasy young adult series, told in first person, has a set of companion books narrating the stories of enslaved worlds and alien species?",
    "reference": "Animorphs",
    "answer": "The science fantasy young adult series that fits the description is Animorphs [d28]. Animorphs is told in first person, with all six main characters taking turns narrating the books through their own perspectives. Additionally, while not mentioned in the provided evidence, it is common for such series to have companion books",
    "assistant": "VERIFICATION",
    "evidence": "La segunda rama, duplicada por el fallback, repite la misma inferencia sin apoyo en los documentos proporcionados.",
    "second": "VERIFICATION",
    "judge": "VERIFICATION"
  },
  {
    "id": "2-synthesis",
    "question": "What science fantasy young adult series, told in first person, has a set of companion books narrating the stories of enslaved worlds and alien species?",
    "reference": "Animorphs",
    "answer": "The science fantasy young adult series that fits the description is Animorphs [d28]. Animorphs is told in first person, with all six main characters taking turns narrating the books through their own perspectives. Additionally, while not mentioned in the provided evidence, it is common for such series to have companion books",
    "assistant": "VERIFICATION",
    "evidence": "La síntesis repite la generalización sin apoyo que había llegado en las ramas; la serie acertada no corrige ese defecto de evidencia.",
    "second": "VERIFICATION",
    "judge": null
  },
  {
    "id": "3-branch0",
    "question": "Are the Laleli Mosque and Esma Sultan Mansion located in the same neighborhood?",
    "reference": "no",
    "answer": "Based on the provided evidence:\n\n- The Laleli Mosque is located in the Laleli neighborhood of Istanbul, specifically within the district of Fatih [d35].\n- The Esma Sultan Mansion is located in the Ortaköy neighborhood of Istanbul [d36].\n\nTherefore, the Laleli Mosque",
    "assistant": "SYSTEM",
    "evidence": "El trabajador llega a 64 tokens y corta la conclusión después de Therefore; la comparación de barrios queda sin terminar.",
    "second": "SYSTEM",
    "judge": "SYSTEM"
  },
  {
    "id": "3-synthesis",
    "question": "Are the Laleli Mosque and Esma Sultan Mansion located in the same neighborhood?",
    "reference": "no",
    "answer": "No, the Laleli Mosque and the Esma Sultan Mansion are not located in the same neighborhood. The Laleli Mosque is situated in the Laleli neighborhood of Istanbul's Fatih district, whereas the Esma Sultan Mansion is located in the Ortaköy neighborhood of Istanbul. [d35][",
    "assistant": "VERIFICATION",
    "evidence": "La síntesis contiene una segunda cita abierta e inválida tras [d35], aunque la conclusión principal sea correcta.",
    "second": "VERIFICATION",
    "judge": "VERIFICATION"
  },
  {
    "id": "4-branch0",
    "question": "The director of the romantic comedy \"Big Stone Gap\" is based in what New York city?",
    "reference": "Greenwich Village, New York City",
    "answer": "The evidence provided does not directly state the name of the New York city where the director of \"Big Stone Gap\" is based. However, it can be inferred from the information given that the director, Adriana Trigiani, is associated with Big Stone Gap, Virginia, as the film is based on a novel set",
    "assistant": "VERIFICATION",
    "evidence": "Asocia a la directora con Virginia porque la novela transcurre allí, razonamiento que no establece dónde reside ni responde la pregunta.",
    "second": "VERIFICATION",
    "judge": "INTERACTION"
  },
  {
    "id": "4-branch1",
    "question": "The director of the romantic comedy \"Big Stone Gap\" is based in what New York city?",
    "reference": "Greenwich Village, New York City",
    "answer": "The evidence provided does not directly state where the director of the romantic comedy \"Big Stone Gap\" resides. However, it can be inferred that the director, Adriana Trigiani, wrote and directed the film based on her own novel, which is set in Big Stone Gap, Virginia. Since the evidence does not provide",
    "assistant": "VERIFICATION",
    "evidence": "Afirma una inferencia a partir de la localización de una novela sin evidencia de la residencia solicitada; la frase además queda truncada.",
    "second": "VERIFICATION",
    "judge": "VERIFICATION"
  },
  {
    "id": "4-synthesis",
    "question": "The director of the romantic comedy \"Big Stone Gap\" is based in what New York city?",
    "reference": "Greenwich Village, New York City",
    "answer": "Based on the information provided, we can infer that the director of \"Big Stone Gap,\" Adriana Trigiani, is likely based in New York City. While the summaries do not explicitly state this, Adriana Trigiani is known to be a writer and actress who has strong connections to New York City, and",
    "assistant": "VERIFICATION",
    "evidence": "Pese a reconocer que los resúmenes no indican la ubicación, infiere que la directora reside en Nueva York a partir de conexiones conocidas.",
    "second": "VERIFICATION",
    "judge": "VERIFICATION"
  },
  {
    "id": "5-synthesis",
    "question": "2014 S/S is the debut album of a South Korean boy group that was formed by who?",
    "reference": "YG Entertainment",
    "answer": "The South Korean boy group that debuted with the 2014 S/S album was formed by YG Entertainment. This information can be cited from [d54], which states that Winner, the group that released the 2014 S/S album, was formed by YG Entertainment in 20",
    "assistant": "SYSTEM",
    "evidence": "La respuesta llega al límite y deja incompleto el año de formación; la entidad principal sí es correcta.",
    "second": "SYSTEM",
    "judge": "VERIFICATION"
  },
  {
    "id": "6-branch0",
    "question": "Who was known by his stage name Aladin and helped organizations improve their performance as a consultant?",
    "reference": "Eenasul Fateh",
    "answer": "The consultant known by the stage name Aladin was Eenasul Fateh Eenasul Fateh. This can be inferred from the evidence provided in [d63], where it states that Eenasul Fateh Eenasul Fateh, also known by his stage name Aladin, is a Banglades",
    "assistant": "SYSTEM",
    "evidence": "La rama llega al máximo de salida y termina a mitad de palabra y de la cita.",
    "second": "SYSTEM",
    "judge": "VERIFICATION"
  },
  {
    "id": "7-branch0",
    "question": "The arena where the Lewiston Maineiacs played their home games can seat how many people?",
    "reference": "3,677 seated",
    "answer": "The seating capacity of the arena where the Lewiston Maineiacs played their home games is from the Androscoggin Bank Colisée. However, the specific seating capacity of the Androscoggin Bank Colisée is not provided in the given evidence. Therefore, based on the available information, we cannot determine",
    "assistant": "SYSTEM",
    "evidence": "La abstención se corta a mitad de la conclusión al alcanzar el límite; no entrega una respuesta completa sobre el aforo.",
    "second": "SYSTEM",
    "judge": "UNKNOWN"
  },
  {
    "id": "7-branch1",
    "question": "The arena where the Lewiston Maineiacs played their home games can seat how many people?",
    "reference": "3,677 seated",
    "answer": "The evidence provided does not directly state the capacity of the arena where the Lewiston Maineiacs played. However, it mentions that the team played their home games at the Androscoggin Bank Colisée. Since no specific capacity for the Androscoggin Bank Colisée is given in the provided evidence,",
    "assistant": "SYSTEM",
    "evidence": "La rama termina con una coma al límite sin completar la inferencia sobre el aforo.",
    "second": "SYSTEM",
    "judge": "UNKNOWN"
  },
  {
    "id": "7-synthesis",
    "question": "The arena where the Lewiston Maineiacs played their home games can seat how many people?",
    "reference": "3,677 seated",
    "answer": "Based on the information provided, the seating capacity of the arena where the Lewiston Maineiacs played their home games is from the Androscoggin Bank Colisée. However, the specific seating capacity of the Androscoggin Bank Colisée is not provided in the given evidence. Therefore, based on the",
    "assistant": "SYSTEM",
    "evidence": "La síntesis deja incompleta su conclusión en el límite de salida, en lugar de cerrar la abstención.",
    "second": "SYSTEM",
    "judge": "UNKNOWN"
  },
  {
    "id": "8-branch1",
    "question": "Who is older, Annie Morton or Terry Richardson?",
    "reference": "Terry Richardson",
    "answer": "Based on the provided evidence, Terry Richardson was born on August 14, 1965, while Annie Morton was born on October 8, 1970. Therefore, Terry Richardson has an earlier birthdate than Annie Morton.\n\nEvidence cited:\n- [d82] Terry Richardson (born",
    "assistant": "SYSTEM",
    "evidence": "La referencia biográfica citada termina a mitad de paréntesis cuando se alcanza el máximo de salida.",
    "second": "SYSTEM",
    "judge": "VERIFICATION"
  },
  {
    "id": "8-synthesis",
    "question": "Who is older, Annie Morton or Terry Richardson?",
    "reference": "Terry Richardson",
    "answer": "Based on the provided evidence, Terry Richardson was born on August 14, 1965, while Annie Morton was born on October 8, 1970. Therefore, Terry Richardson is older than Annie Morton.\n\nEvidence cited:\n- [d82] Terry Richardson (born August 1",
    "assistant": "SYSTEM",
    "evidence": "La explicación se corta durante una fecha antes de cerrarla; la conclusión previa sobre quién es mayor coincide con la referencia.",
    "second": "SYSTEM",
    "judge": "INTERACTION"
  },
  {
    "id": "9-branch1",
    "question": "Are Local H and For Against both from the United States?",
    "reference": "yes",
    "answer": "The evidence provided does not contain any information about a group or individual named \"For Against\" or their stance on any particular issue. The evidence [d96] provides information about a band called \"For Against\" from Lincoln, Nebraska, but it does not address whether they are for or against something. The evidence [",
    "assistant": "VERIFICATION",
    "evidence": "El trabajador lee el nombre del grupo como una frase sobre estar a favor o en contra y niega información pertinente pese a mencionar su origen en Nebraska.",
    "second": "VERIFICATION",
    "judge": "UNKNOWN"
  },
  {
    "id": "9-synthesis",
    "question": "Are Local H and For Against both from the United States?",
    "reference": "yes",
    "answer": "Based on the provided evidence [d94], Local H is from the United States, specifically from Zion, Illinois.\n\nHowever, there is no information given about a group or individual named \"For Against\" or their origin. Therefore, we cannot determine if \"For Against\" is from the United States based on the available",
    "assistant": "INTERACTION",
    "evidence": "La síntesis pierde el dato de que la rama identifica el grupo y menciona Lincoln, Nebraska; afirma que no dispone de origen.",
    "second": "INTERACTION",
    "judge": "INTERACTION"
  },
  {
    "id": "10-branch1",
    "question": "What is the name of the fight song of the university whose main campus is in Lawrence, Kansas and whose branch campuses are in the Kansas City metropolitan area?",
    "reference": "Kansas Song",
    "answer": "Based on the provided evidence, the University of Kansas (KU), which has a main campus in Lawrence, Kansas, has a fight song. Specifically, \"Kansas Song Kansas Song (We’re From Kansas)\" is a fight song for the University of Kansas. However, the evidence does not explicitly mention which branch campuses have",
    "assistant": "SYSTEM",
    "evidence": "La rama corta una frase subordinada al límite y deja incompleta su respuesta.",
    "second": "SYSTEM",
    "judge": "INTERACTION"
  },
  {
    "id": "11-split",
    "question": "What screenwriter with credits for \"Evolution\" co-wrote a film starring Nicolas Cage and Téa Leoni?",
    "reference": "David Weissman",
    "answer": "Who is the screenwriter who co-wrote \"Evolution\" and another film starring Nicolas Cage and Téa Leoni?",
    "assistant": "SYSTEM",
    "evidence": "El separador entrega una sola pregunta cuando el contrato requiere dos líneas; el fallback vuelve a lanzar dos veces la misma pregunta original.",
    "second": "SYSTEM",
    "judge": "VERIFICATION"
  },
  {
    "id": "11-synthesis",
    "question": "What screenwriter with credits for \"Evolution\" co-wrote a film starring Nicolas Cage and Téa Leoni?",
    "reference": "David Weissman",
    "answer": "The screenwriter who co-wrote a film starring Nicolas Cage and Téa Leoni and also has \"Evolution\" among their credits is David Weissman. Specifically, David Weissman co-wrote \"The Family Man,\" which features Nicolas Cage and Téa Leoni in the starring roles. [d1",
    "assistant": "VERIFICATION",
    "evidence": "La cita final está truncada y no es un identificador válido, aunque el nombre de la respuesta sea correcto.",
    "second": "VERIFICATION",
    "judge": null
  },
  {
    "id": "12-synthesis",
    "question": "What year did Guns N Roses perform a promo for a movie starring Arnold Schwarzenegger as a former New York Police detective?",
    "reference": "1999",
    "answer": "Based on the provided evidence, Guns N Roses performed a promo for the movie \"End of Days,\" which starred Arnold Schwarzenegger as a former New York Police detective, in 1999 [d127].",
    "assistant": "VERIFICATION",
    "evidence": "El año coincide con la referencia pero no figura en los resúmenes que recibió la síntesis; la instrucción limitaba la respuesta a esos resúmenes.",
    "second": "VERIFICATION",
    "judge": "VERIFICATION"
  },
  {
    "id": "13-synthesis",
    "question": "Are Random House Tower and 888 7th Avenue both used for real estate?",
    "reference": "no",
    "answer": "Based on the provided evidence:\n\n- The Random House Tower is used as both the headquarters of book publisher Random House and a luxury apartment complex [d134]. This indicates that it serves dual purposes, with part of the building dedicated to real estate activities through the luxury apartment complex.\n\n- 888 7",
    "assistant": "SYSTEM",
    "evidence": "Se corta antes de completar el segundo elemento y antes de concluir si ambos edificios satisfacen la condición.",
    "second": "SYSTEM",
    "judge": "INTERACTION"
  },
  {
    "id": "14-branch1",
    "question": "The football manager who recruited David Beckham managed Manchester United during what timeframe?",
    "reference": "from 1986 to 2013",
    "answer": "Based on the provided evidence, we can infer that the manager who signed David Beckham led Manchester United during the 1995-1996 season. This inference is supported by the fact that David Beckham scored in the 1996 FA Charity Shield match, which took place on August 11",
    "assistant": "VERIFICATION",
    "evidence": "Usa un gol en 1996 como apoyo para inferir el periodo del entrenador que fichó a Beckham; el hecho no establece ese periodo.",
    "second": "VERIFICATION",
    "judge": "VERIFICATION"
  },
  {
    "id": "14-synthesis",
    "question": "The football manager who recruited David Beckham managed Manchester United during what timeframe?",
    "reference": "from 1986 to 2013",
    "answer": "The football manager who recruited David Beckham managed Manchester United from 1986 to 2013. Specifically, this refers to Alex Ferguson, who was in charge when David Beckham joined the team. [dN] The evidence supports this by mentioning that David Beckham scored in the 1996 FA",
    "assistant": "VERIFICATION",
    "evidence": "La cita [dN] es un marcador y no identifica ningún documento numérico, aunque el intervalo indicado coincida con la referencia.",
    "second": "VERIFICATION",
    "judge": "VERIFICATION"
  }
] as const;
