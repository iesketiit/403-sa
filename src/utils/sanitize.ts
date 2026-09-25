// Quita espacios y caracteres invisibles que se cuelan al copiar desde
// WhatsApp (espacio duro, espacio de ancho cero, marcas de dirección de
// texto LTR/RTL, etc.). Se usa en correos y contraseñas: ninguno de los
// dos debería tener espacios, y uno invisible hace fallar el login sin que
// la persona entienda por qué.
const INVISIBLE_AND_SPACES = /[\s ᠎​-‏‪-‮⁠-⁤﻿]/g;

export const stripSpaces = (value: string): string => value.replace(INVISIBLE_AND_SPACES, '');
