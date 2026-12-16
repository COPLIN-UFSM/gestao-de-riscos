from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("riscos", "0015_comentarios_plano_edicao"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="NotificacaoMencao",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("lida", models.BooleanField(db_column="lida", default=False)),
                ("criada_em", models.DateTimeField(auto_now_add=True, db_column="criada_em")),
                (
                    "comentario_monitoramento",
                    models.ForeignKey(
                        blank=True,
                        db_column="id_comentario_monitoramento",
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="notificacoes",
                        to="riscos.comentariomonitoramento",
                    ),
                ),
                (
                    "comentario_plano",
                    models.ForeignKey(
                        blank=True,
                        db_column="id_comentario_plano",
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="notificacoes",
                        to="riscos.comentarioplano",
                    ),
                ),
                (
                    "mencionado_por",
                    models.ForeignKey(
                        db_column="id_mencionado_por",
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="mencoes_realizadas",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "plano",
                    models.ForeignKey(
                        db_column="id_plano",
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="notificacoes_mencoes",
                        to="riscos.risco",
                    ),
                ),
                (
                    "usuario",
                    models.ForeignKey(
                        db_column="id_usuario",
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="notificacoes_mencoes",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "verbose_name": "Notificação de menção",
                "verbose_name_plural": "Notificações de menções",
                "db_table": "notificacoes_mencoes",
                "ordering": ["-criada_em", "-id"],
            },
        ),
        migrations.AddConstraint(
            model_name="notificacaomencao",
            constraint=models.UniqueConstraint(
                condition=models.Q(("comentario_plano__isnull", False)),
                fields=("usuario", "comentario_plano"),
                name="uniq_mencao_comentario_plano",
            ),
        ),
        migrations.AddConstraint(
            model_name="notificacaomencao",
            constraint=models.UniqueConstraint(
                condition=models.Q(("comentario_monitoramento__isnull", False)),
                fields=("usuario", "comentario_monitoramento"),
                name="uniq_mencao_comentario_monitor",
            ),
        ),
    ]
