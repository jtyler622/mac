export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

type Props = { defaults?: { month?: string; day?: string; year?: string } };

export default function BirthdayFields({ defaults = {} }: Props) {
  return (
    <div className="age-fields">
      <label>
        <span>Month</span>
        <select name="month" required defaultValue={defaults.month ?? ""}>
          <option value="" disabled>Month</option>
          {MONTHS.map((m, i) => (
            <option key={m} value={i + 1}>{m}</option>
          ))}
        </select>
      </label>
      <label>
        <span>Day</span>
        <input name="day" type="number" inputMode="numeric" min={1} max={31} placeholder="DD" required defaultValue={defaults.day} />
      </label>
      <label>
        <span>Year</span>
        <input name="year" type="number" inputMode="numeric" min={1900} max={2100} placeholder="YYYY" required defaultValue={defaults.year} />
      </label>
    </div>
  );
}
