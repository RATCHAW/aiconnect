// The bookshop's page, a server component: it lists the catalog in the server's HTML, and renders the client
// component that holds the chat (BookChat.tsx). The panel's button sits where the page renders it, above the list.

import { BOOKS } from '../lib/catalog.ts';
import { BookChat } from './BookChat.tsx';

export default function Home() {
  return (
    <main>
      <h1>The bookshop</h1>
      <p>Ask the assistant for a book that fits your mood. It searches this catalog with your own AI account.</p>
      <BookChat />
      <ul className="books">
        {BOOKS.map((book) => (
          <li key={book.title}>
            <strong>{book.title}</strong> by {book.author}, {book.pages} pages
            <span className="moods">{book.mood.join(', ')}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}
