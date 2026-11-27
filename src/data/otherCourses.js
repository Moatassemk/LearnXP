// Lessons and quizzes for the non-React courses. Same shape as the React content.
// lesson: { module, duration, lead, sections: [[heading, text]], code, file, lang, key }
// question: { topic, question, options, correct, explanation }

export const javascriptContent = {
  lessonTitles: ['Variables and Data Types', 'Functions', 'Conditions and Loops', 'Arrays', 'Objects'],
  lessons: {
    'Variables and Data Types': {
      module: 'MODULE 1 · THE BASICS', duration: '6 min', lang: 'JS', file: 'variables.js',
      lead: 'Store information in variables and learn the main kinds of values JavaScript can handle.',
      sections: [
        ['Declaring variables', 'Use const for values that never get reassigned and let for values that change. Avoid var in modern code.'],
        ['Common data types', 'JavaScript has strings, numbers, booleans, null, undefined, objects and more. The typeof operator tells you the type of a value.'],
      ],
      code: `const name = "Alex";\nlet score = 10;\nscore = score + 5;\n\nconsole.log(typeof name);  // "string"\nconsole.log(score);        // 15`,
      key: 'Prefer const by default, and switch to let only when the value must change.',
    },
    'Functions': {
      module: 'MODULE 1 · THE BASICS', duration: '7 min', lang: 'JS', file: 'functions.js',
      lead: 'Package reusable logic into functions that take inputs and return results.',
      sections: [
        ['Defining a function', 'A function groups statements under a name. It can receive parameters and send a value back with return.'],
        ['Arrow functions', 'Arrow functions are a shorter syntax, very common for small callbacks such as the ones used with array methods.'],
      ],
      code: `function add(a, b) {\n  return a + b;\n}\n\nconst double = (n) => n * 2;\n\nconsole.log(add(2, 3));   // 5\nconsole.log(double(4));   // 8`,
      key: 'A function without a return statement returns undefined.',
    },
    'Conditions and Loops': {
      module: 'MODULE 2 · CONTROL FLOW', duration: '8 min', lang: 'JS', file: 'flow.js',
      lead: 'Make decisions with if statements and repeat work with loops.',
      sections: [
        ['if / else', 'An if statement runs a block only when its condition is true. Use === to compare values without type conversion.'],
        ['Loops', 'A for loop repeats code a set number of times. A while loop repeats as long as its condition stays true.'],
      ],
      code: `for (let i = 1; i <= 3; i++) {\n  if (i % 2 === 0) {\n    console.log(i + " is even");\n  } else {\n    console.log(i + " is odd");\n  }\n}`,
      key: 'Use === instead of == to avoid surprising type conversions.',
    },
    'Arrays': {
      module: 'MODULE 2 · DATA', duration: '8 min', lang: 'JS', file: 'arrays.js',
      lead: 'Work with ordered lists of values using arrays and their built-in methods.',
      sections: [
        ['Creating and reading arrays', 'Arrays are written with square brackets and indexed from 0. The length property gives the number of items.'],
        ['map, filter and push', 'push adds an item. map transforms every item into a new array. filter keeps only the items that pass a test.'],
      ],
      code: `const nums = [1, 2, 3, 4];\nnums.push(5);\n\nconst doubled = nums.map(n => n * 2);\nconst even = nums.filter(n => n % 2 === 0);\n\nconsole.log(doubled); // [2, 4, 6, 8, 10]\nconsole.log(even);    // [2, 4]`,
      key: 'map and filter return a new array and leave the original unchanged.',
    },
    'Objects': {
      module: 'MODULE 3 · DATA', duration: '7 min', lang: 'JS', file: 'objects.js',
      lead: 'Group related information into objects made of key–value pairs.',
      sections: [
        ['Properties', 'An object stores named properties. Read them with dot notation, or with brackets when the key is dynamic.'],
        ['Destructuring', 'Destructuring pulls properties out of an object into variables in a single line.'],
      ],
      code: `const user = { name: "Alex", level: 3 };\n\nconsole.log(user.name);   // "Alex"\nuser.level = 4;\n\nconst { name, level } = user;\nconsole.log(name, level); // "Alex" 4`,
      key: 'Objects are collections of key–value pairs, and values can be functions too.',
    },
  },
  quiz: [
    { topic: 'Variables', question: 'Which keyword declares a variable that cannot be reassigned?', options: ['var', 'let', 'const', 'static'], correct: 2, explanation: 'const creates a binding that cannot be reassigned.' },
    { topic: 'Functions', question: 'What does a function return if it has no return statement?', options: ['0', 'null', 'An empty string', 'undefined'], correct: 3, explanation: 'Without return, a function gives back undefined.' },
    { topic: 'Control flow', question: 'Which operator compares value AND type?', options: ['=', '==', '===', '=>'], correct: 2, explanation: '=== is the strict equality operator.' },
    { topic: 'Arrays', question: 'Which array method creates a new array by transforming each item?', options: ['push', 'map', 'pop', 'length'], correct: 1, explanation: 'map applies a function to each item and returns a new array.' },
    { topic: 'Objects', question: 'How do you read the name property of an object called user?', options: ['user->name', 'user(name)', 'user.name', 'user::name'], correct: 2, explanation: 'Use dot notation: user.name.' },
  ],
};

export const databaseContent = {
  lessonTitles: ['What is a Database?', 'Tables and Keys', 'Querying with SELECT', 'Filtering and Sorting', 'Joining Tables'],
  lessons: {
    'What is a Database?': {
      module: 'MODULE 1 · FOUNDATIONS', duration: '6 min', lang: 'SQL', file: 'overview.sql',
      lead: 'Understand why applications store their data in databases instead of plain files.',
      sections: [
        ['Organised, reliable storage', 'A database stores data in an organised way so it can be searched, updated and shared safely by many users at once.'],
        ['Relational databases', 'Relational databases such as PostgreSQL and MySQL organise data into tables and use SQL (Structured Query Language) to work with it.'],
      ],
      code: `-- A first look at SQL\nSELECT 'Hello, database!' AS message;`,
      key: 'SQL is the standard language used to talk to relational databases.',
    },
    'Tables and Keys': {
      module: 'MODULE 1 · FOUNDATIONS', duration: '8 min', lang: 'SQL', file: 'tables.sql',
      lead: 'Learn how tables, rows, columns and keys structure your data.',
      sections: [
        ['Rows and columns', 'A table is a grid: each column is an attribute (such as name) and each row is one record (such as one student).'],
        ['Primary and foreign keys', 'A primary key uniquely identifies each row. A foreign key points to a primary key in another table, linking the two.'],
      ],
      code: `CREATE TABLE students (\n  id INTEGER PRIMARY KEY,\n  name TEXT NOT NULL,\n  city TEXT\n);\n\nINSERT INTO students (id, name, city)\nVALUES (1, 'Alex', 'Rabat');`,
      key: 'Every table should have a primary key that uniquely identifies each row.',
    },
    'Querying with SELECT': {
      module: 'MODULE 2 · QUERIES', duration: '7 min', lang: 'SQL', file: 'select.sql',
      lead: 'Read data from a table with the SELECT statement.',
      sections: [
        ['Choosing columns', 'SELECT lists the columns you want and FROM names the table. Use * to select every column.'],
        ['Limiting results', 'LIMIT restricts how many rows come back, which is handy while exploring large tables.'],
      ],
      code: `SELECT name, city\nFROM students\nLIMIT 10;`,
      key: 'SELECT chooses columns, FROM chooses the table.',
    },
    'Filtering and Sorting': {
      module: 'MODULE 2 · QUERIES', duration: '8 min', lang: 'SQL', file: 'filter.sql',
      lead: 'Narrow results with WHERE and put them in order with ORDER BY.',
      sections: [
        ['WHERE', 'WHERE keeps only the rows that match a condition. Combine conditions with AND and OR.'],
        ['ORDER BY', 'ORDER BY sorts the result. Add DESC for descending order; the default is ascending.'],
      ],
      code: `SELECT name, score\nFROM students\nWHERE score >= 50 AND city = 'Rabat'\nORDER BY score DESC;`,
      key: 'WHERE filters rows before they are returned; ORDER BY sorts what remains.',
    },
    'Joining Tables': {
      module: 'MODULE 3 · RELATIONSHIPS', duration: '9 min', lang: 'SQL', file: 'join.sql',
      lead: 'Combine rows from two tables using the keys that relate them.',
      sections: [
        ['INNER JOIN', 'An INNER JOIN returns only rows that have a match in both tables, using a condition written after ON.'],
        ['Why join?', 'Splitting data across tables avoids repetition. Joins let you bring it back together when you need a full picture.'],
      ],
      code: `SELECT students.name, courses.title\nFROM enrollments\nINNER JOIN students ON students.id = enrollments.student_id\nINNER JOIN courses ON courses.id = enrollments.course_id;`,
      key: 'A JOIN connects tables through a foreign key and the primary key it points to.',
    },
  },
  quiz: [
    { topic: 'Basics', question: 'What does SQL stand for?', options: ['Simple Query Logic', 'Structured Query Language', 'Standard Question List', 'Stored Query Library'], correct: 1, explanation: 'SQL means Structured Query Language.' },
    { topic: 'Keys', question: 'What does a primary key do?', options: ['Encrypts the table', 'Uniquely identifies each row', 'Sorts the rows', 'Deletes duplicate tables'], correct: 1, explanation: 'A primary key uniquely identifies every row in its table.' },
    { topic: 'Queries', question: 'Which statement reads data from a table?', options: ['INSERT', 'UPDATE', 'SELECT', 'DROP'], correct: 2, explanation: 'SELECT retrieves data from one or more tables.' },
    { topic: 'Filtering', question: 'Which clause keeps only rows that match a condition?', options: ['ORDER BY', 'WHERE', 'LIMIT', 'FROM'], correct: 1, explanation: 'WHERE filters rows by a condition.' },
    { topic: 'Joins', question: 'What does an INNER JOIN return?', options: ['All rows of both tables', 'Only rows with a match in both tables', 'Only the first table', 'Only unmatched rows'], correct: 1, explanation: 'INNER JOIN keeps rows that match on the join condition.' },
  ],
};

export const webContent = {
  lessonTitles: ['How the Web Works', 'HTML Structure', 'Styling with CSS', 'Responsive Layouts', 'Adding JavaScript'],
  lessons: {
    'How the Web Works': {
      module: 'MODULE 1 · FOUNDATIONS', duration: '6 min', lang: 'HTTP', file: 'request.http',
      lead: 'See what happens between typing an address and seeing a page.',
      sections: [
        ['Clients and servers', 'Your browser (the client) sends a request to a server. The server answers with a response, usually HTML, CSS and JavaScript.'],
        ['URLs and HTTP', 'A URL tells the browser where to go. HTTP is the protocol used for the request and response; HTTPS adds encryption.'],
      ],
      code: `GET /index.html HTTP/1.1\nHost: example.com\n\nHTTP/1.1 200 OK\nContent-Type: text/html`,
      key: 'The web is a conversation: the browser asks, the server answers.',
    },
    'HTML Structure': {
      module: 'MODULE 1 · FOUNDATIONS', duration: '7 min', lang: 'HTML', file: 'index.html',
      lead: 'Give a page meaning and structure with HTML elements.',
      sections: [
        ['Elements and tags', 'HTML uses tags such as h1, p and a to describe content. Most elements have an opening and a closing tag.'],
        ['Semantic HTML', 'Elements like header, main, nav and footer describe the role of each part of the page, which helps accessibility and search engines.'],
      ],
      code: `<main>\n  <h1>My first page</h1>\n  <p>Hello, <a href="/about">world</a>!</p>\n</main>`,
      key: 'Use semantic elements so browsers and assistive tools understand your page.',
    },
    'Styling with CSS': {
      module: 'MODULE 2 · STYLE', duration: '8 min', lang: 'CSS', file: 'style.css',
      lead: 'Control colours, spacing and typography with CSS rules.',
      sections: [
        ['Selectors and properties', 'A CSS rule has a selector that picks elements and declarations that style them, such as color or font-size.'],
        ['The box model', 'Every element is a box made of content, padding, border and margin. Understanding it is the key to layout.'],
      ],
      code: `.card {\n  padding: 16px;\n  border: 1px solid #ddd;\n  border-radius: 12px;\n  color: #111827;\n}`,
      key: 'The box model: content, then padding, then border, then margin.',
    },
    'Responsive Layouts': {
      module: 'MODULE 2 · STYLE', duration: '9 min', lang: 'CSS', file: 'layout.css',
      lead: 'Make a layout that adapts to phones, tablets and desktops.',
      sections: [
        ['Flexbox and Grid', 'Flexbox arranges items along one axis; Grid arranges them in rows and columns. Both make responsive design far easier.'],
        ['Media queries', 'A media query applies styles only when a condition is true, for example when the screen is narrower than 700 pixels.'],
      ],
      code: `.grid {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n  gap: 16px;\n}\n\n@media (max-width: 700px) {\n  .grid { grid-template-columns: 1fr; }\n}`,
      key: 'Design for small screens first, then enhance for larger ones.',
    },
    'Adding JavaScript': {
      module: 'MODULE 3 · INTERACTIVITY', duration: '8 min', lang: 'JS', file: 'script.js',
      lead: 'Bring the page to life by reacting to what the user does.',
      sections: [
        ['The DOM', 'The browser turns HTML into the DOM, a tree of objects. JavaScript can read and change it.'],
        ['Events', 'Use addEventListener to run code when something happens, such as a click.'],
      ],
      code: `const button = document.querySelector("#save");\n\nbutton.addEventListener("click", () => {\n  button.textContent = "Saved!";\n});`,
      key: 'JavaScript changes the page by manipulating the DOM in response to events.',
    },
  },
  quiz: [
    { topic: 'Basics', question: 'In the client–server model, what is the browser?', options: ['The server', 'The database', 'The client', 'The router'], correct: 2, explanation: 'The browser is the client that sends requests to a server.' },
    { topic: 'HTML', question: 'Which tag is used for the main heading of a page?', options: ['<p>', '<h1>', '<div>', '<head>'], correct: 1, explanation: '<h1> marks the top-level heading.' },
    { topic: 'CSS', question: 'Which part of the box model is outside the border?', options: ['Content', 'Padding', 'Margin', 'Outline text'], correct: 2, explanation: 'Margin is the space outside an element’s border.' },
    { topic: 'Responsive', question: 'What does a media query do?', options: ['Loads a video', 'Applies styles when a condition is true', 'Sends data to a server', 'Compresses images'], correct: 1, explanation: 'Media queries apply CSS only when their condition matches, such as a screen width.' },
    { topic: 'JavaScript', question: 'What does the DOM represent?', options: ['A database', 'The page as a tree of objects', 'A CSS file', 'A web server'], correct: 1, explanation: 'The Document Object Model is the page’s structure as objects JavaScript can change.' },
  ],
};

export const gitContent = {
  lessonTitles: ['What is Version Control?', 'Your First Commit', 'Branching', 'Merging and Conflicts', 'GitHub and Remotes'],
  lessons: {
    'What is Version Control?': {
      module: 'MODULE 1 · BASICS', duration: '5 min', lang: 'GIT', file: 'terminal',
      lead: 'Learn why developers track every change to their code.',
      sections: [
        ['A history of your project', 'Version control records snapshots of your files so you can see what changed, go back in time and work with others without overwriting their work.'],
        ['Git and GitHub', 'Git is the tool that tracks changes on your computer. GitHub is a website that hosts Git repositories so teams can share them.'],
      ],
      code: `git --version\ngit init`,
      key: 'Git tracks changes locally; GitHub is a place to share them.',
    },
    'Your First Commit': {
      module: 'MODULE 1 · BASICS', duration: '7 min', lang: 'GIT', file: 'terminal',
      lead: 'Save a snapshot of your work with add and commit.',
      sections: [
        ['The staging area', 'git add chooses which changes go into the next snapshot. git status shows what is staged or modified.'],
        ['Committing', 'git commit saves the staged changes with a message describing what you did. Write messages that explain the why.'],
      ],
      code: `git status\ngit add index.html\ngit commit -m "Add homepage"\ngit log --oneline`,
      key: 'A commit is a snapshot; its message should explain the change.',
    },
    'Branching': {
      module: 'MODULE 2 · COLLABORATION', duration: '7 min', lang: 'GIT', file: 'terminal',
      lead: 'Work on new ideas safely using branches.',
      sections: [
        ['Why branches?', 'A branch is an independent line of work. You can try a feature without touching the stable main branch.'],
        ['Creating and switching', 'git switch -c creates and moves to a new branch. git branch lists your branches.'],
      ],
      code: `git switch -c feature/login\n# ...edit files...\ngit add .\ngit commit -m "Add login form"`,
      key: 'Branches let you experiment without breaking the main code.',
    },
    'Merging and Conflicts': {
      module: 'MODULE 2 · COLLABORATION', duration: '8 min', lang: 'GIT', file: 'terminal',
      lead: 'Bring branches back together and resolve conflicts calmly.',
      sections: [
        ['Merging', 'git merge brings the commits of one branch into the current branch.'],
        ['Conflicts', 'A conflict happens when two branches changed the same lines. Git marks the conflict in the file; you choose the final text, then add and commit.'],
      ],
      code: `git switch main\ngit merge feature/login\n\n# If there is a conflict:\n# edit the file, then\ngit add .\ngit commit`,
      key: 'A conflict is normal: edit the file, keep the right lines, then commit.',
    },
    'GitHub and Remotes': {
      module: 'MODULE 3 · SHARING', duration: '7 min', lang: 'GIT', file: 'terminal',
      lead: 'Publish your work and collaborate through a remote repository.',
      sections: [
        ['Remotes', 'A remote is a copy of your repository hosted elsewhere, usually called origin. git push sends your commits; git pull fetches others’ work.'],
        ['Pull requests', 'On GitHub, a pull request proposes merging a branch and gives teammates a place to review and discuss the changes.'],
      ],
      code: `git remote add origin https://github.com/you/project.git\ngit push -u origin main\ngit pull`,
      key: 'Push shares your commits; pull brings in your teammates’ commits.',
    },
  },
  quiz: [
    { topic: 'Basics', question: 'What is Git used for?', options: ['Editing images', 'Tracking changes to files', 'Hosting websites only', 'Compiling code'], correct: 1, explanation: 'Git is a version control system that tracks changes.' },
    { topic: 'Commits', question: 'Which command saves staged changes as a snapshot?', options: ['git push', 'git commit', 'git clone', 'git status'], correct: 1, explanation: 'git commit records the staged changes.' },
    { topic: 'Branches', question: 'Why do developers create branches?', options: ['To delete history', 'To work on changes in isolation', 'To rename files', 'To speed up the computer'], correct: 1, explanation: 'Branches isolate work until it is ready to merge.' },
    { topic: 'Merging', question: 'When does a merge conflict happen?', options: ['When two branches edit the same lines', 'When a branch is deleted', 'When Git is updated', 'When you push twice'], correct: 0, explanation: 'Git cannot decide automatically when both sides changed the same lines.' },
    { topic: 'Remotes', question: 'What does git push do?', options: ['Downloads teammates’ work', 'Sends your commits to a remote', 'Creates a branch', 'Undoes a commit'], correct: 1, explanation: 'git push uploads your local commits to the remote repository.' },
  ],
};
