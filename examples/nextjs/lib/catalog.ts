// The bookshop's catalog and the search behind its one tool. The page lists the books on the server and the MCP route
// at app/api/mcp searches them for the visitor's model. It holds no framework code, so its test runs in plain Node.

export interface Book {
  title: string;
  author: string;
  mood: string[];
  pages: number;
}

export const BOOKS: Book[] = [
  { title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', mood: ['thoughtful', 'cold'], pages: 304 },
  { title: 'Piranesi', author: 'Susanna Clarke', mood: ['dreamy', 'calm', 'mysterious'], pages: 272 },
  { title: 'The Hobbit', author: 'J. R. R. Tolkien', mood: ['cosy', 'adventurous'], pages: 310 },
  { title: 'Project Hail Mary', author: 'Andy Weir', mood: ['funny', 'adventurous', 'hopeful'], pages: 496 },
  { title: 'Gilead', author: 'Marilynne Robinson', mood: ['calm', 'thoughtful', 'hopeful'], pages: 247 },
];

// The catalog's mood words, offered to the model as the only values of `mood`: a word outside them, such as cozy for
// the catalog's cosy, would find no book.
export const MOODS = [...new Set(BOOKS.flatMap((book) => book.mood))].sort();

// A limit above the longest book filters nothing, so the schema stops there.
export const LONGEST_BOOK = Math.max(...BOOKS.map((book) => book.pages));

// A model may write the page limit as text, such as "300", so a numeric string counts as the number it names, and
// null counts as no limit. Any other value stays as it came, and the schema answers it with an error the model reads.
export function pagesFromText(value: unknown): unknown {
  if (value === null) {
    return undefined;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const number = Number(value);
    return Number.isFinite(number) ? number : value;
  }
  return value;
}

export interface BookSearch {
  mood?: string;
  maxPages?: number;
}

// The books of the mood within the page limit. With no filter it lists every book, and no match gives [].
export function searchBooks({ mood, maxPages = Infinity }: BookSearch): Book[] {
  return BOOKS.filter((book) => (!mood || book.mood.includes(mood)) && book.pages <= maxPages);
}
