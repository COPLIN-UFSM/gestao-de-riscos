import django.utils.timezone
from django.db import migrations, models


def clear_legacy_creation_timestamps(apps, schema_editor):
    PlanoAcao = apps.get_model("riscos", "PlanoAcao")
    Monitoramento = apps.get_model("riscos", "Monitoramento")
    PlanoAcao.objects.using(schema_editor.connection.alias).update(criado_em=None)
    Monitoramento.objects.using(schema_editor.connection.alias).update(criado_em=None)


class Migration(migrations.Migration):

    dependencies = [
        ("riscos", "0011_audit_planos_monitoramentos"),
    ]

    operations = [
        migrations.AlterField(
            model_name="planoacao",
            name="criado_em",
            field=models.DateTimeField(
                blank=True,
                db_column="criado_em",
                default=django.utils.timezone.now,
                null=True,
            ),
        ),
        migrations.AlterField(
            model_name="monitoramento",
            name="criado_em",
            field=models.DateTimeField(
                blank=True,
                db_column="criado_em",
                default=django.utils.timezone.now,
                null=True,
            ),
        ),
        migrations.RunPython(
            clear_legacy_creation_timestamps,
            migrations.RunPython.noop,
        ),
    ]
