import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { DeleteButton } from "@/components/form-helpers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getT } from "@/i18n/server";
import { changeRole, deleteUser, toggleActive } from "./actions";
import { CreateUserForm, ResetCodeButton, ResetPasswordForm } from "./user-forms";

export async function generateMetadata() {
  return { title: (await getT()).users.shortTitle };
}

export default async function UsersPage() {
  const admin = await requireAdmin();
  const t = await getT();
  const u = t.users;
  const users = await prisma.user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, role: true, active: true, createdAt: true },
  });

  return (
    <>
      <PageHeader title={u.title} description={u.description} />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>{u.accounts}</CardTitle>
          </CardHeader>
          <Table>
            <THead>
              <tr>
                <TH>{u.cols.name}</TH>
                <TH>{u.cols.email}</TH>
                <TH>{u.cols.role}</TH>
                <TH>{u.cols.status}</TH>
                <TH>{u.cols.created}</TH>
                <TH className="text-right">{u.cols.actions}</TH>
              </tr>
            </THead>
            <TBody>
              {users.map((row) => {
                const self = row.id === admin.id;
                return (
                  <TR key={row.id} className={row.active ? "" : "opacity-60"}>
                    <TD className="font-medium">
                      {row.name}
                      {self && <span className="ml-1 text-xs text-gray-500">({t.common.words.you})</span>}
                    </TD>
                    <TD>{row.email}</TD>
                    <TD>
                      <Badge variant={row.role === "ADMIN" ? "info" : "default"}>{t.common.roles[row.role]}</Badge>
                    </TD>
                    <TD>
                      <Badge variant={row.active ? "success" : "danger"}>{row.active ? u.active : u.disabled}</Badge>
                    </TD>
                    <TD>{t.fmt.date(row.createdAt)}</TD>
                    <TD>
                      <div className="flex flex-wrap items-start justify-end gap-1">
                        {!self && <ResetCodeButton userId={row.id} name={row.name} />}
                        <ResetPasswordForm userId={row.id} />
                        {!self && (
                          <>
                            <form action={changeRole}>
                              <input type="hidden" name="id" value={row.id} />
                              <input type="hidden" name="role" value={row.role === "ADMIN" ? "STAFF" : "ADMIN"} />
                              <Button variant="ghost" size="sm" type="submit">
                                {row.role === "ADMIN" ? u.makeStaff : u.makeAdmin}
                              </Button>
                            </form>
                            <form action={toggleActive}>
                              <input type="hidden" name="id" value={row.id} />
                              <Button variant="ghost" size="sm" type="submit">
                                {row.active ? u.disable : u.enable}
                              </Button>
                            </form>
                            <DeleteButton action={deleteUser} id={row.id} confirmText={u.deleteConfirm(row.name)} />
                          </>
                        )}
                      </div>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>{u.newAccount}</CardTitle>
          </CardHeader>
          <CardContent>
            <CreateUserForm />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
