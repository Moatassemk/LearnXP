// React Fundamentals content (moved out of the page components).
const reactLessons = {
  'Introduction to React': {
    module: 'MODULE 1 · GETTING STARTED', duration: '6 min',
    lead: 'Discover why React is used to build interactive, component-based user interfaces.',
    sections: [
      ['What is React?', 'React is a JavaScript library for building user interfaces. It lets you describe what the screen should look like and updates the page when your data changes.'],
      ['Think in components', 'Instead of building one huge page, split the interface into small pieces such as a Header, CourseCard, or ProfileBadge. Each piece can be reused.']
    ], code: `function Welcome() {\n  return <h1>Hello, React!</h1>;\n}\n\nexport default Welcome;`, file: 'Welcome.jsx', key: 'A React app is a tree of small, reusable UI components.'
  },
  'Understanding Components': {
    module: 'MODULE 1 · COMPONENTS', duration: '8 min',
    lead: 'Learn how to create reusable pieces of interface with JavaScript functions.',
    sections: [
      ['A component is a function', 'A React component is usually a JavaScript function whose name starts with a capital letter and which returns JSX.'],
      ['Reuse your UI', 'Once a component exists, you can render it in multiple places. Updating the component lets you improve every instance consistently.']
    ], code: `function CourseCard() {\n  return (\n    <article>\n      <h2>React Fundamentals</h2>\n      <p>Beginner · 8 lessons</p>\n    </article>\n  );\n}`, file: 'CourseCard.jsx', key: 'Component names start with a capital letter, for example CourseCard.'
  },
  'Introduction to JSX': {
    module: 'MODULE 1 · JSX', duration: '7 min',
    lead: 'JSX lets you describe UI with a syntax that looks familiar to HTML inside JavaScript.',
    sections: [
      ['JSX is JavaScript syntax', 'JSX is not exactly HTML. Use className instead of class, close every tag, and wrap JavaScript expressions in curly braces.'],
      ['Insert dynamic values', 'Curly braces let you display variables and expressions directly inside your interface.']
    ], code: `const learner = "Alex";\n\nfunction Greeting() {\n  return <h1 className="title">\n    Hello, {learner}!\n  </h1>;\n}`, file: 'Greeting.jsx', key: 'Use className for CSS classes and { } to insert JavaScript expressions.'
  },
  'Understanding Props': {
    module: 'MODULE 2 · COMPONENTS', duration: '8 min',
    lead: 'Props let you pass information from one component to another, making components flexible and reusable.',
    sections: [
      ['What are props?', 'Components receive data from their parent through properties, commonly called props. Think of props like function arguments: they help a component adapt to the information it receives.'],
      ['Why do props matter?', 'Props help you create reusable components without duplicating code. You can pass strings, numbers, arrays, objects, and even functions as props.']
    ], code: `function Welcome({ name }) {\n  return <h1>Hello, {name}!</h1>;\n}\n\n<Welcome name="Alex" />`, file: 'Welcome.jsx', key: 'Props are read-only. A component should never modify the props it receives.'
  },
  'State and Events': {
    module: 'MODULE 2 · INTERACTIVITY', duration: '9 min',
    lead: 'Make your interface respond to clicks and remember information with state.',
    sections: [
      ['What is state?', 'State is data a component remembers between renders. When state changes, React renders the component again so the UI stays in sync.'],
      ['Respond to an event', 'Event handlers such as onClick run a function when a user interacts with the page. Use the setter returned by useState to update state.']
    ], code: `import { useState } from 'react';\n\nfunction Counter() {\n  const [count, setCount] = useState(0);\n  return <button onClick={() =>\n    setCount(count + 1)\n  }>Count: {count}</button>;\n}`, file: 'Counter.jsx', key: 'Update state with its setter; do not change state variables directly.'
  },
  'React Hooks': {
    module: 'MODULE 3 · HOOKS', duration: '10 min',
    lead: 'Hooks let function components use React features such as state and effects.',
    sections: [
      ['Meet useState and useEffect', 'useState stores changing values. useEffect is used to synchronize a component with something outside React, such as a browser API.'],
      ['Follow the Rules of Hooks', 'Call Hooks at the top level of React components or custom Hooks. Do not call them inside loops, conditions, or nested functions.']
    ], code: `import { useState } from 'react';\n\nfunction Toggle() {\n  const [isOn, setIsOn] = useState(false);\n  return <button onClick={() => setIsOn(!isOn)}>\n    {isOn ? 'On' : 'Off'}\n  </button>;\n}`, file: 'Toggle.jsx', key: 'Call Hooks at the top level of a component, not inside conditions or loops.'
  },
  'Working with Forms': {
    module: 'MODULE 3 · FORMS', duration: '8 min',
    lead: 'Build forms that keep input values in React state and respond to submission.',
    sections: [
      ['Controlled inputs', 'A controlled input receives its value from state and updates that state through onChange. This gives React control over the form value.'],
      ['Handle submission', 'Use onSubmit on the form and prevent the browser’s default page reload when you want to handle the data in React.']
    ], code: `function NameForm() {\n  const [name, setName] = useState('');\n  function handleSubmit(event) {\n    event.preventDefault();\n    alert(name);\n  }\n  return <form onSubmit={handleSubmit}>\n    <input value={name}\n      onChange={e => setName(e.target.value)} />\n    <button>Save</button>\n  </form>;\n}`, file: 'NameForm.jsx', key: 'Controlled inputs use value and onChange to keep form data in React state.'
  },
  'Final Quiz': {
    module: 'COURSE CHECKPOINT', duration: '5 questions',
    lead: 'You have reached the checkpoint. Review the main React concepts, then test your knowledge.',
    sections: [
      ['Before you begin', 'The quiz covers components, JSX, props, state, and Hooks. You need at least 3 correct answers out of 5 to pass.'],
      ['Ready to test yourself?', 'Your quiz result will be saved to this account. Pass the quiz to unlock the course completion status.']
    ], code: `Components  → reusable UI\nJSX         → describe the interface\nProps       → pass data to children\nState       → remember changing values\nHooks       → use React features`, file: 'React recap', key: 'Small components, one-way props, and state updates are core React concepts.'
  }
};

const reactQuiz = [
  { topic: 'Components', question: 'What is a React component?', options: ['A database table', 'A reusable piece of UI', 'A CSS property', 'A browser extension'], correct: 1, explanation: 'Components are reusable building blocks of a React interface.' },
  { topic: 'Props', question: 'How does a parent component pass data to a child?', options: ['Through CSS', 'Through a database', 'Through props', 'Through HTML comments'], correct: 2, explanation: 'Props pass data from a parent component to a child component.' },
  { topic: 'JSX', question: 'What is JSX in React?', options: ['A database management tool', 'A CSS framework', 'A syntax extension for JavaScript', 'A backend programming language'], correct: 2, explanation: 'JSX lets you write HTML-like markup inside JavaScript.' },
  { topic: 'State', question: 'What is state commonly used for?', options: ['Styling text only', 'Storing data that can change over time', 'Installing packages', 'Creating database servers'], correct: 1, explanation: 'State stores component data that can change and trigger a re-render.' },
  { topic: 'Rendering', question: 'What should you return from a typical React function component?', options: ['A SQL query', 'A CSS file', 'A package.json file', 'JSX or React elements'], correct: 3, explanation: 'A function component returns React elements, often written using JSX.' },
];

export const reactContent = {
  lessonTitles: ['Introduction to React', 'Understanding Components', 'Introduction to JSX', 'Understanding Props', 'State and Events', 'React Hooks', 'Working with Forms'],
  lessons: Object.fromEntries(Object.entries(reactLessons).map(([title, lesson]) => [title, { lang: 'JSX', ...lesson }])),
  quiz: reactQuiz,
};
