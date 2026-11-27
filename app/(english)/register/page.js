import RegistrationForm from "../../../components/registration-form";
import { registrationSource } from "../../../lib/registration";

export const metadata = {
  title: "පන්ති ලියාපදිංචිය | Class registration",
  description: "Register for Waruna Rathnayaka’s Sinhala-medium Science classes for Grades 6–11.",
};

export default async function RegisterPage({ searchParams }) {
  const query = await searchParams;
  const grade = typeof query.grade === "string" && /^(?:[6-9]|1[01])$/.test(query.grade) ? query.grade : "";
  return <RegistrationForm initialGrade={grade} source={registrationSource(query.utm_source ?? query.source)} />;
}
