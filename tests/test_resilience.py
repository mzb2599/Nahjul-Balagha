from resilience import is_transient


def test_status_code_marks_service_errors_transient():
    class ServerError(Exception):
        status_code = 503

    assert is_transient(ServerError())


def test_status_code_marks_invalid_request_permanent():
    class RequestError(Exception):
        status_code = 400

    assert not is_transient(RequestError())


def test_timeout_message_is_transient():
    assert is_transient(TimeoutError("The request timed out"))
