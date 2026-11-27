import React from 'react';

// Keeps one crashing page from blanking the whole app. `resetKey` (the current address) clears the error when the learner navigates.
export class ErrorBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error('LearnXP crashed:', error); }
  componentDidUpdate(previous) { if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false }); }
  render() {
    if (!this.state.failed) return this.props.children;
    const inline = this.props.inline;
    return <div role="alert" style={inline ? { padding: '48px 16px', textAlign: 'center' } : { minHeight: '100vh', display: 'grid', placeItems: 'center', textAlign: 'center', padding: 24 }}>
      <div><h1>Something went wrong</h1><p>Your progress is saved. {inline ? 'Try another page or reload.' : 'Please reload the page.'}</p><button className="button button-primary" onClick={() => window.location.reload()}>Reload</button></div>
    </div>;
  }
}
