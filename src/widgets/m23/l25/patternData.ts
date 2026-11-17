export const patternData = [
  {
    "pattern": "cadena",
    "question": "I have 10 liters of orange drink that are two-thirds water and I wish to add it to 15 liters of pineapple drink that is three-fifths water. But as I pour it, I spill one liter of the orange drink. How much water is in the remaining 24 liters?",
    "gold": "15",
    "answer": "To determine the amount of water in the remaining 24 liters of the mixture, we need to calculate the amount of water in the orange drink and the pineapple drink before and after the spill, and then sum these amounts.\n\n1. **Calculate the amount of water in the 10 liters of orange drink:**\n   - The orange drink is two-thirds water.\n   - Amount of water in the orange drink = \\( \\frac{2}{3} \\times 1",
    "exact": false,
    "nodes": [
      {
        "id": "extraer",
        "deps": [],
        "ms": 9937,
        "tokens": 195
      },
      {
        "id": "resolver",
        "deps": [
          "extraer"
        ],
        "ms": 11197,
        "tokens": 299
      }
    ]
  },
  {
    "pattern": "ruta",
    "question": "I have 10 liters of orange drink that are two-thirds water and I wish to add it to 15 liters of pineapple drink that is three-fifths water. But as I pour it, I spill one liter of the orange drink. How much water is in the remaining 24 liters?",
    "gold": "15",
    "answer": "Let's break down the problem step by step.\n\n1. **Calculate the amount of water in the orange drink:**\n   - The orange drink is 10 liters, and it is two-thirds water.\n   - Amount of water in the orange drink = \\(10 \\times \\frac{2}{3} = \\frac{20}{3} \\approx 6.67\\) liters.\n\n2. **Calculate the amount of water spilled:**\n   -",
    "exact": false,
    "nodes": [
      {
        "id": "enrutar",
        "deps": [],
        "ms": 1497,
        "tokens": 110
      },
      {
        "id": "resolver",
        "deps": [
          "enrutar"
        ],
        "ms": 9941,
        "tokens": 204
      }
    ]
  },
  {
    "pattern": "paralelo",
    "question": "I have 10 liters of orange drink that are two-thirds water and I wish to add it to 15 liters of pineapple drink that is three-fifths water. But as I pour it, I spill one liter of the orange drink. How much water is in the remaining 24 liters?",
    "gold": "15",
    "answer": "1. **Determine the amount of water in the orange drink before spilling:**\n   - The orange drink is 10 liters and is two-thirds water.\n   - Amount of water in the orange drink = \\( \\frac{2}{3} \\times 10 = \\frac{20}{3} \\approx 6.67 \\) liters.\n\n2. **Account for the spilled orange drink:**\n   - One liter of the orange drink",
    "exact": false,
    "nodes": [
      {
        "id": "trabajador 1",
        "deps": [],
        "ms": 9969,
        "tokens": 197
      },
      {
        "id": "trabajador 2",
        "deps": [],
        "ms": 9938,
        "tokens": 197
      },
      {
        "id": "trabajador 3",
        "deps": [],
        "ms": 9952,
        "tokens": 197
      },
      {
        "id": "combinar",
        "deps": [
          "trabajador 1",
          "trabajador 2",
          "trabajador 3"
        ],
        "ms": 13444,
        "tokens": 490
      }
    ]
  },
  {
    "pattern": "orquestador",
    "question": "I have 10 liters of orange drink that are two-thirds water and I wish to add it to 15 liters of pineapple drink that is three-fifths water. But as I pour it, I spill one liter of the orange drink. How much water is in the remaining 24 liters?",
    "gold": "15",
    "answer": "### Step 2: Calculate the amount of water in the orange drink before spilling.\nThe orange drink is 10 liters and is two-thirds water. So, the amount of water in the orange drink is:\n\\[\n\\frac{2}{3} \\times 10 = \\frac{20}{3} \\approx 6.67 \\text{ liters}\n\\]\n\n### Step 3: Calculate the amount of water in the orange drink after",
    "exact": false,
    "nodes": [
      {
        "id": "plan",
        "deps": [],
        "ms": 5079,
        "tokens": 147
      },
      {
        "id": "trabajador 1",
        "deps": [
          "plan"
        ],
        "ms": 10128,
        "tokens": 216
      },
      {
        "id": "trabajador 2",
        "deps": [
          "plan"
        ],
        "ms": 10250,
        "tokens": 226
      },
      {
        "id": "combinar",
        "deps": [
          "trabajador 1",
          "trabajador 2"
        ],
        "ms": 12566,
        "tokens": 396
      }
    ]
  },
  {
    "pattern": "evaluador",
    "question": "I have 10 liters of orange drink that are two-thirds water and I wish to add it to 15 liters of pineapple drink that is three-fifths water. But as I pour it, I spill one liter of the orange drink. How much water is in the remaining 24 liters?",
    "gold": "15",
    "answer": "Let's carefully check the solution step by step to ensure accuracy.\n\n1. **Calculate the amount of water in the 10 liters of orange drink before spilling:**\n\n   The orange drink is two-thirds water. So, the amount of water in the 10 liters of orange drink is:\n   \\[\n   \\frac{2}{3} \\times 10 = \\frac{20}{3} \\approx 6.67 \\text{",
    "exact": false,
    "nodes": [
      {
        "id": "borrador",
        "deps": [],
        "ms": 9797,
        "tokens": 193
      },
      {
        "id": "evaluar",
        "deps": [
          "borrador"
        ],
        "ms": 12579,
        "tokens": 293
      },
      {
        "id": "revisar",
        "deps": [
          "evaluar"
        ],
        "ms": 13920,
        "tokens": 396
      }
    ]
  }
] as const;
