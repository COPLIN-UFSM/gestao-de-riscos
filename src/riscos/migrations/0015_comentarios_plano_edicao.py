from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("riscos", "0014_monitoramento_avancou_tratamento"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="comentariomonitoramento",
            name="editado_em",
            field=models.DateTimeField(blank=True, db_column="editado_em", null=True),
        ),
        migrations.AddField(
            model_name="comentariomonitoramento",
            name="editado_por",
            field=models.ForeignKey(
                blank=True,
                db_column="id_editado_por",
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="edicoes_comentarios_monitoramento",
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.CreateModel(
            name="ComentarioPlano",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("comentario", models.TextField(db_column="comentario")),
                ("data_hora", models.DateTimeField(auto_now_add=True, db_column="data_hora")),
                ("editado_em", models.DateTimeField(blank=True, db_column="editado_em", null=True)),
                (
                    "editado_por",
                    models.ForeignKey(
                        blank=True,
                        db_column="id_editado_por",
                        null=True,
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="edicoes_comentarios_plano",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "plano",
                    models.ForeignKey(
                        db_column="id_plano",
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="comentarios",
                        to="riscos.risco",
                    ),
                ),
                (
                    "usuario",
                    models.ForeignKey(
                        db_column="id_usuario",
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="comentarios_plano",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "verbose_name": "Comentário do Plano",
                "verbose_name_plural": "Comentários do Plano",
                "db_table": "comentarios_plano",
                "ordering": ["data_hora", "id"],
            },
        ),
    ]
