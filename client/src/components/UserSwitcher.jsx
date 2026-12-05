/** "Acting as" picker. Stands in for real login: the server looks up the role itself. */
export default function UserSwitcher({ users, userId, onChange }) {
  return (
    <label className="user-switcher">
      Acting as
      <select value={userId} onChange={(e) => onChange(Number(e.target.value))}>
        {users.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name} ({u.role})
          </option>
        ))}
      </select>
    </label>
  );
}
